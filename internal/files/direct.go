package files

import (
	"os"
	"path"

	appmessage "github.com/Sanjeever/termquay/internal/message"
	"github.com/pkg/sftp"
)

func OpenDirectExisting(client *sftp.Client, remote string, flags int) (*sftp.File, error) {
	_, uid, err := writeAccount(client)
	if err != nil {
		return nil, err
	}
	protected, err := protectedWriteDirectory(client, path.Dir(remote), uid, false)
	if err != nil {
		return nil, err
	}
	if !protected {
		return nil, appmessage.New("backend:directOverwriteRequiresProtectedPath", "原地覆盖需要无法被其他账号替换的实际目录路径")
	}
	info, err := client.Lstat(remote)
	if err != nil {
		return nil, err
	}
	if !info.Mode().IsRegular() || info.Mode()&(os.ModeSetuid|os.ModeSetgid|os.ModeSticky) != 0 {
		return nil, appmessage.New("backend:directOverwriteRequiresRegularFile", "原地覆盖仅支持不含特殊权限位的普通文件")
	}
	return client.OpenFile(remote, flags)
}

func SaveDirect(client *sftp.Client, document Document) (Document, error) {
	data, err := EncodeDocument(document)
	if err != nil {
		return Document{}, err
	}
	file, err := OpenDirectExisting(client, document.Path, os.O_RDWR)
	if err != nil {
		return Document{}, err
	}
	defer file.Close()
	info, err := file.Stat()
	if err != nil {
		return Document{}, err
	}
	if info.Size() > MaxEditSize {
		return Document{}, appmessage.New("backend:fileExceedsEditingSizeLimit", "文件超过编辑大小限制")
	}
	current, _, err := readFileContent(file, document.Path, info)
	if err != nil {
		return Document{}, err
	}
	if current.Revision != document.Revision {
		return Document{}, appmessage.New("backend:remoteFileChangedReadItAgainAndCompare", "远端文件已变化，请重新读取后比较，当前草稿已保留")
	}
	if _, err = file.WriteAt(data, 0); err == nil {
		err = file.Truncate(int64(len(data)))
	}
	if err == nil {
		err = file.Close()
	}
	if err != nil {
		return Document{}, DirectWriteError(err)
	}
	result, err := ReadEncoded(client, document.Path, document.Encoding)
	if err != nil {
		return Document{}, DirectWriteError(err)
	}
	if document.LineEnding == "LF" || document.LineEnding == "CRLF" {
		result.LineEnding = document.LineEnding
	}
	return result, nil
}

func DirectWriteError(err error) error {
	return appmessage.Errorf("backend:directWriteMayBeIncomplete", "直接写入失败，远端文件可能只写入了一部分：%w", err)
}
