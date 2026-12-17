import { SUITE_NAME } from '@renderer/shell/brand'

export function TitleBar(): React.JSX.Element {
  return (
    <div className="flex h-8 shrink-0 items-center bg-surface-container pr-[calc(100vw_-_env(titlebar-area-width,100vw)_+_var(--spacing)*3)] pl-4 select-none [-webkit-app-region:drag]">
      <h1 className="text-sm leading-5 font-medium text-on-surface">{SUITE_NAME}</h1>
    </div>
  )
}
