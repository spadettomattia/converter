import type { AppId } from '@renderer/shell/history'

export type RouteLabel = {
  readonly text: string
  readonly backLabel: string
}

export type AppManifest<Route> = {
  readonly id: AppId
  readonly icon: string
  readonly label: string
  readonly returnLabel: string
  readonly describe: (route: Route) => RouteLabel
}
