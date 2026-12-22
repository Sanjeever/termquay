package app

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"

	"strings"
	"sync"
	"time"

	"github.com/Sanjeever/termquay/internal/ai"
	appmessage "github.com/Sanjeever/termquay/internal/message"
	terminal "github.com/Sanjeever/termquay/internal/ssh"
	"github.com/Sanjeever/termquay/internal/store"
)

const maxAIRuns = 2
const maxAIToolResultBytes = 16 << 10
const maxAIRunDuration = 30 * time.Minute
const aiSummaryReserve = 2 * time.Minute

var errAIRunTimeout = appmessage.New("backend:aITurnExceededItsRuntimeBudgetFurtherModel", "AI 轮次已达到运行时限，后续模型请求与工具已停止；已发出的远端操作需核对实际状态")
var errAIBudgetSummary = appmessage.New("backend:aiBudgetSummary", "本轮运行预算即将用尽，工具已停止，已转入结果总结")

type AIMessage struct {
	// Summary contains public provider text for display outside the transcript sent to models.
	Summary string `json:"summary,omitempty"`
	// ElapsedMS measures a model request or a tool call including approval time.
	ElapsedMS int64         `json:"elapsed_ms,omitempty"`
	Result    *AIToolResult `json:"result,omitempty"`
	Seq       int           `json:"seq"`
	RunID     string        `json:"run_id"`
	Message   ai.Message    `json:"message"`
	State     string        `json:"state"`
	CreatedAt int64         `json:"created_at"`
}

type AIConversationPage struct {
	Conversation  store.AIConversation `json:"conversation"`
	CurrentTarget string               `json:"current_target"`
	Messages      []AIMessage          `json:"messages"`
	HasMore       bool                 `json:"has_more"`
}

type AIPendingApproval struct {
	Shell          string      `json:"shell"`
	Token          string      `json:"token"`
	Call           ai.ToolCall `json:"call"`
	TimeoutSeconds int         `json:"timeout_seconds"`
}

type AIToolDecision struct {
	// Answer is delivered only to a pending user question.
	Answer         string `json:"answer,omitempty"`
	Workspace      string `json:"workspace"`
	RunID          string `json:"run_id"`
	ConversationID string `json:"conversation_id"`
	Token          string `json:"token"`
	CallID         string `json:"call_id"`
	Arguments      string `json:"arguments"`
	TimeoutSeconds int    `json:"timeout_seconds"`
}

type AIRunView struct {
	// LiveSummary is the provider's public preview for the current response.
	LiveSummary string `json:"live_summary,omitempty"`
	// ToolID identifies the current sequential operation within a batch.
	ToolID string `json:"tool_id,omitempty"`
	// ToolStartedAt is the Unix start time in milliseconds for the active operation.
	ToolStartedAt int64 `json:"tool_started_at,omitempty"`
	// Model identifies the deployment actually used for this turn.
	Model string `json:"model,omitempty"`
	// Effort reflects the effective request setting, independent of later edits.
	Effort string `json:"effort,omitempty"`
	// Mode is fixed for the entire run, including queued messages.
	Mode string `json:"mode"`
	// Queued counts pending steering and follow-up messages.
	Queued int `json:"queued"`
	// InputTokens aggregates provider-reported prompt usage.
	InputTokens int `json:"input_tokens"`
	// OutputTokens aggregates generated tokens including compaction.
	OutputTokens        int                    `json:"output_tokens"`
	ModelStartedAt      int64                  `json:"model_started_at"`
	ModelLastActivityAt int64                  `json:"model_last_activity_at"`
	ID                  string                 `json:"id"`
	Workspace           string                 `json:"workspace"`
	ConversationID      string                 `json:"conversation_id"`
	State               string                 `json:"state"`
	LiveText            string                 `json:"live_text"`
	Pending             *AIPendingApproval     `json:"pending,omitempty"`
	LastSeq             int                    `json:"last_seq"`
	Revision            uint64                 `json:"revision"`
	Compressed          bool                   `json:"compressed"`
	Error               string                 `json:"error"`
	ErrorMessage        *appmessage.Descriptor `json:"error_message,omitempty"`
}

type AIStartRequest struct {
	// Effort overrides the selected profile for this turn. Empty uses the provider default.
	Effort *string `json:"effort,omitempty"`
	// Profile selects the encrypted endpoint for this run.
	Profile string `json:"profile,omitempty"`
	// Mode controls the maximum tool set for this request.
	Mode               string         `json:"mode,omitempty"`
	Workspace          string         `json:"workspace"`
	ConversationID     string         `json:"conversation_id"`
	Text               string         `json:"text"`
	References         []ai.Reference `json:"references"`
	AcceptTargetChange bool           `json:"accept_target_change"`
}

type aiWorkspaceConversation struct {
	owner *workspaceOwner
	id    string
}
type aiRun struct {
	// library holds a snapshot scoped to the verified route.
	library AILibrary
	// answer belongs to the currently pending question.
	answer string
	// queues are consumed at Pi's steering and follow-up boundaries.
	queues map[string][]string
	// sealed rejects input after the last follow-up poll.
	sealed bool
	// prompt is the initial input for Pi's per-turn context.
	prompt          string
	environment     terminal.RemoteEnvironment
	mu              sync.Mutex
	view            AIRunView
	owner           *workspaceOwner
	originalTarget  string
	config          ai.Config
	ctx             context.Context
	cancel          context.CancelFunc
	done            chan struct{}
	approval        chan bool
	rejected        map[string]bool
	unknownScripts  map[string]bool
	cancelCause     context.CancelCauseFunc
	budgetTimer     *time.Timer
	budgetRemaining time.Duration
	budgetStartedAt time.Time
}

func aiID() string { return base64.RawURLEncoding.EncodeToString(randomBytes(18)) }
func aiArchive(owner *workspaceOwner, workspace string) string {
	if owner.connectionID != "" {
		return "connection:" + owner.connectionID
	}
	return "temporary:" + workspace
}

func aiConversationAllowed(owner *workspaceOwner, workspace string, c store.AIConversation) bool {
	if owner.connectionID == "" {
		return c.ConnectionID == "" && strings.HasPrefix(c.Archive, "temporary:") && c.Target == owner.target
	}
	return c.Archive == aiArchive(owner, workspace)
}

func (a *AppService) aiOwner(workspace string, expected *workspaceOwner) (*workspaceOwner, error) {
	a.mu.Lock()
	defer a.mu.Unlock()
	owner := a.workspaces[workspace]
	if workspace == "" || owner == nil || (expected != nil && owner != expected) || a.closed || a.appLocked.Load() || owner.ctx.Err() != nil {
		return nil, appmessage.New("backend:theAITurnSSSHInstanceDisconnectedOr", "AI 所属 SSH 实例已断开、变化或应用已锁定")
	}
	return owner, nil
}

func (a *AppService) aiAvailable(workspace string) (*workspaceOwner, error) {
	if a.aiStopped {
		return nil, appmessage.New("backend:aIServiceExited", "AI 服务已退出")
	}
	owner, err := a.aiOwner(workspace, nil)
	if err != nil {
		return nil, err
	}
	c, err := a.aiConfig()
	if err == nil && !c.Enabled {
		err = appmessage.New("backend:aIAssistantDisabled", "AI 助手已关闭")
	}
	return owner, err
}

func (a *AppService) cancelAIWork() {
	a.aiMu.Lock()
	defer a.aiMu.Unlock()
	a.cancelAILocked()
}

func (a *AppService) cancelAILocked() {
	if a.aiJob != nil {
		a.aiJob.cancel()
	}
	for _, run := range a.aiRuns {
		run.cancel()
	}
	for _, cancel := range a.aiTests {
		cancel()
	}
}

func (a *AppService) closeAIWorkspace(workspace string) {
	a.aiMu.Lock()
	defer a.aiMu.Unlock()
	if run := a.aiRuns[workspace]; run != nil {
		run.cancel()
		delete(a.aiRuns, workspace)
	}
	delete(a.aiCurrent, workspace)
}

func (a *AppService) shutdownAI() error {
	a.aiMu.Lock()
	a.aiStopped = true
	a.cancelAILocked()
	a.aiMu.Unlock()
	a.aiWorkers.Wait()
	a.storeMu.Lock()
	defer a.storeMu.Unlock()
	return errors.Join(a.aiSaveError, a.aiRuntime.Close())
}

// AIActivity omits prompts, output and single-use approval details.
type AIActivity struct {
	// Sessions maps live SSH sessions to their interactive turn state.
	Sessions map[string]string `json:"sessions"`
	// Job identifies the investigation currently holding execution slots.
	Job string `json:"job"`
}

func (a *AppService) GetAIActivity() AIActivity {
	a.aiMu.Lock()
	defer a.aiMu.Unlock()
	v := AIActivity{Sessions: make(map[string]string)}
	if a.aiStopped || a.appLocked.Load() {
		return v
	}
	if a.aiJob != nil {
		v.Job = a.aiJob.id
	}
	for workspace, run := range a.aiRuns {
		if run.ctx.Err() != nil || run.owner.ctx.Err() != nil {
			continue
		}
		run.mu.Lock()
		state := run.view.State
		if state == "awaiting_approval" && run.view.Pending != nil && run.view.Pending.Call.Name == "ask_user" {
			state = "awaiting_answer"
		}
		run.mu.Unlock()
		switch state {
		case "running", "awaiting_approval", "awaiting_answer", "compressing":
			v.Sessions[workspace] = state
		}
	}
	return v
}

func (a *AppService) GetAIRun(workspace string) (AIRunView, error) {
	a.aiMu.Lock()
	defer a.aiMu.Unlock()
	if _, err := a.aiAvailable(workspace); err != nil {
		return AIRunView{}, err
	}
	if run := a.aiRuns[workspace]; run != nil {
		return run.snapshot(), nil
	}
	current := a.aiCurrent[workspace]
	return AIRunView{Workspace: workspace, ConversationID: current.id, State: "idle"}, nil
}

func (run *aiRun) snapshot() AIRunView {
	run.mu.Lock()
	defer run.mu.Unlock()
	view := run.view
	if view.Pending != nil {
		pending := *view.Pending
		view.Pending = &pending
	}
	return view
}

func (a *AppService) StopAIRun(workspace, runID string) error {
	a.aiMu.Lock()
	defer a.aiMu.Unlock()
	if a.appLocked.Load() {
		return appmessage.New("backend:applicationLocked", "应用已锁定")
	}
	run := a.aiRuns[workspace]
	if run == nil || run.view.ID != runID {
		return appmessage.New("backend:aITurnNoLongerValid", "AI 轮次已失效")
	}
	run.cancel()
	return nil
}

func (a *AppService) StartAIRun(ctx context.Context, request AIStartRequest) (AIRunView, error) {
	if request.Mode == "" {
		request.Mode = "agent"
	}
	if request.Mode != "ask" && request.Mode != "investigate" && request.Mode != "agent" {
		return AIRunView{}, appmessage.New("backend:invalidAgentMode", "无效的助手模式")
	}
	if len(request.Text) > ai.MaxInputBytes || len(request.References) > 4 || strings.ContainsRune(request.Text, 0) {
		return AIRunView{}, appmessage.New("backend:aIInputOrReferencesExceedTheLimit", "AI 输入或引用超过限制")
	}
	referenceBytes := 0
	for _, r := range request.References {
		if r.Workspace != request.Workspace || (r.Terminal == "" && r.Kind != "snapshot" && r.Kind != "draft") || len(r.Kind) > 16 || len(r.Terminal) > 128 || len(r.Label) > 512 {
			return AIRunView{}, appmessage.New("backend:terminalReferenceDoesNotBelongToThisWorkspace", "终端引用不属于当前工作区")
		}
		referenceBytes += len(r.Text)
	}
	if referenceBytes > ai.MaxReferenceBytes || (strings.TrimSpace(request.Text) == "" && referenceBytes == 0) {
		return AIRunView{}, appmessage.New("backend:enterAQuestionAndKeepReferencesWithinThe", "请输入问题；引用总量不能超过限制")
	}
	a.aiMu.Lock()
	defer a.aiMu.Unlock()
	owner, err := a.aiAvailable(request.Workspace)
	if err != nil {
		return AIRunView{}, err
	}
	active := 0
	if a.aiJob != nil {
		if a.aiJob.conversations[request.ConversationID] || a.aiJob.workspaces[request.Workspace] {
			return AIRunView{}, errJobBusy
		}
		active = a.aiJob.slots
	}
	for workspace, run := range a.aiRuns {
		select {
		case <-run.done:
		default:
			active++
			if workspace == request.Workspace || run.view.ConversationID == request.ConversationID {
				return AIRunView{}, appmessage.New("backend:thisWorkspaceOrConversationAlreadyHasARunning", "当前工作区或对话已有运行轮次")
			}
		}
	}
	if active >= maxAIRuns {
		return AIRunView{}, appmessage.New("backend:concurrentAITurnLimitReached", "AI 同时运行数量达到上限")
	}
	current := a.aiCurrent[request.Workspace]
	if current.owner != owner || current.id != request.ConversationID || request.ConversationID == "" {
		return AIRunView{}, appmessage.New("backend:openAConversationForThisWorkspaceFirst", "请先打开当前工作区对话")
	}
	config, err := a.aiConfig()
	if err != nil {
		return AIRunView{}, err
	}
	config, err = request.modelConfig(config)
	if err != nil {
		return AIRunView{}, err
	}
	a.storeMu.Lock()
	c, err := a.store.AIConversation(ctx, request.ConversationID)
	var library AILibrary
	if err == nil {
		library, err = a.aiLibraryLocked(owner)
	}
	a.storeMu.Unlock()
	if err != nil {
		return AIRunView{}, err
	}
	if !aiConversationAllowed(owner, request.Workspace, c) {
		return AIRunView{}, appmessage.New("backend:aIConversationDoesNotBelongToThisConnection", "AI 对话不属于当前连接")
	}
	if err := library.prepare(&request, referenceBytes); err != nil {
		return AIRunView{}, err
	}
	if len(request.Text) > ai.MaxInputBytes {
		return AIRunView{}, appmessage.New("backend:aIInputOrReferencesExceedTheLimit", "AI 输入或引用超过限制")
	}
	if c.Target != owner.target && !request.AcceptTargetChange {
		return AIRunView{}, appmessage.New("backend:connectionDestinationChangedVerifyTheOriginalAndCurrent", "连接目标已变化，请核对原目标与当前目标")
	}
	if err := ctx.Err(); err != nil {
		return AIRunView{}, err
	}
	runCtx, cancelCause := context.WithCancelCause(context.WithoutCancel(ctx))
	cancel := func() { cancelCause(context.Canceled) }
	stopOwner := context.AfterFunc(owner.ctx, cancel)
	run := &aiRun{owner: owner, originalTarget: c.Target, config: config, ctx: runCtx, cancel: cancel, done: make(chan struct{}), approval: make(chan bool, 1), rejected: map[string]bool{}, unknownScripts: map[string]bool{}, cancelCause: cancelCause, budgetRemaining: maxAIRunDuration}
	run.view = AIRunView{ID: aiID(), Workspace: request.Workspace, ConversationID: c.ID, State: "running", Revision: 1, Compressed: c.SummaryThrough > 0}
	if err := a.repairAITail(run); err != nil {
		cancel()
		stopOwner()
		return AIRunView{}, err
	}
	if c.Title == "新对话" {
		title := strings.TrimSpace(request.Text)
		if title == "" {
			title = "终端引用"
		}
		c.Title = string([]rune(title)[:min(48, len([]rune(title)))])
		a.storeMu.Lock()
		err = a.store.UpdateAIConversation(ctx, c)
		a.storeMu.Unlock()
		if err != nil {
			cancel()
			stopOwner()
			return AIRunView{}, err
		}
	}
	if _, err := a.persistAIMessage(run, ai.Message{Role: "user", Content: request.Text, References: request.References}, "complete"); err != nil {
		cancel()
		stopOwner()
		return AIRunView{}, err
	}
	if a.aiRuns == nil {
		a.aiRuns = map[string]*aiRun{}
	}
	a.aiRuns[request.Workspace] = run
	run.prompt = request.Text
	run.library = library
	run.view.Mode = request.Mode
	run.view.Model = config.Model
	run.view.Effort = config.Effort
	run.queues = map[string][]string{}
	run.mu.Lock()
	run.resumeBudgetLocked()
	run.mu.Unlock()
	a.aiWorkers.Add(1)
	go func() { defer a.aiWorkers.Done(); defer stopOwner(); a.executeAIRun(runCtx, run) }()
	a.emitAIChanged(run)
	return run.snapshot(), nil
}

func (run *aiRun) resumeBudgetLocked() {
	if run.ctx.Err() != nil {
		return
	}
	if run.budgetRemaining <= 0 {
		run.cancelCause(errAIRunTimeout)
		return
	}
	run.budgetStartedAt = time.Now()
	run.budgetTimer = time.AfterFunc(run.budgetRemaining, func() {
		run.mu.Lock()
		defer run.mu.Unlock()
		if !run.budgetStartedAt.IsZero() && time.Since(run.budgetStartedAt) >= run.budgetRemaining {
			run.cancelCause(errAIRunTimeout)
		}
	})
}

func (run *aiRun) pauseBudgetLocked() {
	if run.budgetTimer != nil {
		run.budgetTimer.Stop()
	}
	if run.budgetStartedAt.IsZero() {
		return
	}
	run.budgetRemaining -= time.Since(run.budgetStartedAt)
	run.budgetStartedAt = time.Time{}
	if run.budgetRemaining <= 0 {
		run.cancelCause(errAIRunTimeout)
	}
}

func (run *aiRun) remainingBudget() time.Duration {
	run.mu.Lock()
	defer run.mu.Unlock()
	remaining := run.budgetRemaining
	if !run.budgetStartedAt.IsZero() {
		remaining -= time.Since(run.budgetStartedAt)
	}
	return remaining
}

func (a *AppService) persistAIMessage(run *aiRun, message ai.Message, state string) (AIMessage, error) {
	return a.saveAIMessage(run, AIMessage{Message: message, State: state})
}

func (a *AppService) saveAIMessage(run *aiRun, m AIMessage) (AIMessage, error) {
	m.RunID = run.view.ID
	m.CreatedAt = time.Now().UnixMilli()
	b, err := json.Marshal(m)
	if err != nil {
		return m, err
	}
	ctx, cancel := context.WithTimeout(context.WithoutCancel(run.ctx), 10*time.Second)
	defer cancel()
	a.storeMu.Lock()
	if a.store == nil {
		err = appmessage.New("backend:aIHistoryStorageUnavailable", "AI 历史存储不可用")
	} else {
		m.Seq, err = a.store.AppendAIMessage(ctx, run.view.ConversationID, string(b))
	}
	if err != nil && a.aiSaveError == nil {
		a.aiSaveError = appmessage.Errorf("backend:aIHistoryWasNotSavedCompletely", "AI 历史未完整保存: %w", err)
	}
	a.storeMu.Unlock()
	if err != nil {
		return m, err
	}
	run.mu.Lock()
	run.view.LastSeq = m.Seq
	run.view.Revision++
	run.mu.Unlock()
	return m, nil
}
