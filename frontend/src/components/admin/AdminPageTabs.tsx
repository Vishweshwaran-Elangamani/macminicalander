import type {
  ReactNode,
} from 'react'

type AdminPageTab =
  | 'records'
  | 'page-log'

type AdminPageTabsProps = {
  activeTab: AdminPageTab
  onChange: (
    tab: AdminPageTab,
  ) => void
  recordsLabel?: string
  children: ReactNode
}

export function AdminPageTabs({
  activeTab,
  onChange,
  recordsLabel = 'Records',
  children,
}: AdminPageTabsProps) {
  return (
    <>
      <div className="mb-5 flex w-fit rounded-lg border border-slate-300 bg-white p-1 shadow-sm">
        <button
          type="button"
          onClick={() =>
            onChange('records')
          }
          className={[
            'rounded-md px-5 py-2 text-sm font-bold',
            activeTab === 'records'
              ? 'bg-blue-700 text-white'
              : 'text-slate-700 hover:bg-slate-100',
          ].join(' ')}
        >
          {recordsLabel}
        </button>

        <button
          type="button"
          onClick={() =>
            onChange('page-log')
          }
          className={[
            'rounded-md px-5 py-2 text-sm font-bold',
            activeTab === 'page-log'
              ? 'bg-blue-700 text-white'
              : 'text-slate-700 hover:bg-slate-100',
          ].join(' ')}
        >
          Page Log
        </button>
      </div>

      {children}
    </>
  )
}

export type {
  AdminPageTab,
}
