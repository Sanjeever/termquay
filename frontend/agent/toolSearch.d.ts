// Narrow host contract for the pinned Pi tool_search factory in build.mjs.
// The worker provides no dynamic imports, native commands or extension UI.
declare module 'termquay:pi-tool-search' {
  export function createToolSearchExtension(): (api: {
    getActiveTools(): string[];
    getAllTools(): {
      name: string;
      description: string;
      parameters: object;
      exposure: 'direct' | 'deferred';
    }[];
    setActiveTools(names: string[]): void;
    registerTool(tool: {
      name: string;
      execute(
        id: string,
        params: { query: string; limit?: number },
      ): Promise<{ details: { loaded: string[] } }>;
    }): void;
  }) => void;
}
