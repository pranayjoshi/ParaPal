import { createContext, useContext, type ReactNode } from 'react'

export type EmgFlowContextValue = {
  liveData: number[][] | null
  lastRecordedData: number[][] | null
}

const EmgFlowContext = createContext<EmgFlowContextValue>({
  liveData: null,
  lastRecordedData: null,
})

export function EmgFlowProvider({ value, children }: { value: EmgFlowContextValue; children: ReactNode }) {
  return <EmgFlowContext.Provider value={value}>{children}</EmgFlowContext.Provider>
}

export function useEmgFlowCharts() {
  return useContext(EmgFlowContext)
}
