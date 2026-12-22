import {
  BookOpenText,
  Container,
  Database,
  File,
  FileArchive,
  FileAudio,
  FileCode2,
  FileCog,
  FileImage,
  FileJson,
  FileKey,
  FileSpreadsheet,
  FileText,
  FileVideo,
  Folder,
  FolderCode,
  FolderCog,
  FolderGit2,
  FolderLock,
  FolderOpen,
  GitBranch,
  Link,
  Logs,
  Package,
  ScrollText,
  SquareTerminal,
  Type,
  type LucideIcon,
} from 'lucide-react';
import { fileIconKind } from './fileIcons';

const icons: Record<string, LucideIcon> = {
  'folder-config': FolderCog,
  'folder-git': FolderGit2,
  'folder-secure': FolderLock,
  'folder-code': FolderCode,
  'folder-docker': Folder,
  'folder-package': Folder,
  folder: Folder,
  archive: FileArchive,
  audio: FileAudio,
  config: FileCog,
  database: Database,
  docker: Container,
  document: FileText,
  executable: SquareTerminal,
  file: File,
  font: Type,
  git: GitBranch,
  image: FileImage,
  json: FileJson,
  license: ScrollText,
  link: Link,
  lock: FileKey,
  log: Logs,
  markdown: BookOpenText,
  nginx: FileCog,
  package: Package,
  pdf: FileText,
  shell: SquareTerminal,
  spreadsheet: FileSpreadsheet,
  text: FileText,
  toml: FileCog,
  video: FileVideo,
  yaml: FileCog,
};

export default function FileIcon({
  name,
  directory,
  symlink,
  mode,
  expanded = false,
}: {
  name: string;
  directory: boolean;
  symlink: boolean;
  mode: string;
  expanded?: boolean;
}) {
  const kind = fileIconKind({ name, directory, symlink, mode });
  const Glyph = expanded && icons[kind] === Folder ? FolderOpen : (icons[kind] ?? FileCode2);
  return (
    <Glyph
      className="file-type-icon"
      data-file-icon={kind}
      size={15}
      strokeWidth={1.65}
      aria-hidden="true"
    />
  );
}
