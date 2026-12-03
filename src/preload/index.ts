import { contextBridge } from 'electron'

import type { RendererApi } from '@shared/api'

const api: RendererApi = {}

contextBridge.exposeInMainWorld('api', api)
