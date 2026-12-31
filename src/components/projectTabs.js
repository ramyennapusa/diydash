// Every tab a project can show, in display order. Ids match the server's visibleTabs.
export const PROJECT_TABS = [
  { id: 'tasks', label: '✅ Tasks', name: 'Tasks' },
  { id: 'pictures', label: '📸 Photos', name: 'Photos' },
  { id: 'references', label: '🔗 Links', name: 'Links' },
  { id: 'supplies', label: '🛠️ Supplies', name: 'Supplies' },
  { id: 'notes', label: '📝 Notes', name: 'Notes' },
  { id: 'documents', label: '📄 Documents', name: 'Documents' },
  { id: 'budget', label: '💰 Budget', name: 'Budget' },
]
const DEFAULT_TAB_IDS = PROJECT_TABS.map(t => t.id)

export const visibleTabIds = (project) => {
  const wanted = Array.isArray(project?.visibleTabs) && project.visibleTabs.length ? project.visibleTabs : DEFAULT_TAB_IDS
  const ids = PROJECT_TABS.map(t => t.id).filter(id => wanted.includes(id))
  return ids.length ? ids : DEFAULT_TAB_IDS
}
