import { type CSSProperties } from 'react';
import '../../styles/docker.css';
import DockerToolbar from './DockerToolbar';
import ContainerList from './ContainerList';
import ContainerDetails from './ContainerDetails';
import useDockerWorkspace from './useDockerWorkspace';

export type { DockerTarget } from './useDockerWorkspace';
export default function DockerWorkspace({
  onBack,
  ...props
}: Parameters<typeof useDockerWorkspace>[0] & { onBack?(): void }) {
  const model = useDockerWorkspace(props);
  const { workspace, sidebarWidth } = model;

  return (
    <div
      className="docker-workspace"
      style={{ '--docker-sidebar-width': `${sidebarWidth}px` } as CSSProperties}
    >
      <DockerToolbar model={model} onBack={onBack} />
      {workspace && (
        <div className="docker-body">
          <ContainerList model={model} />
          <ContainerDetails model={model} />
        </div>
      )}
    </div>
  );
}
