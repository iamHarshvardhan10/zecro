// Permission catalog. Roles store a list of these keys; the frontend renders the
// role editor from PERMISSION_GROUPS (GET /api/roles/permissions).

export const PERMISSION_GROUPS = [
  {
    module: 'organization',
    label: 'Organization',
    permissions: [
      { key: 'org.manage', label: 'Edit organization details' },
      { key: 'billing.manage', label: 'Change subscription plan' },
    ],
  },
  {
    module: 'members',
    label: 'Members & roles',
    permissions: [
      { key: 'members.view', label: 'View members' },
      { key: 'members.invite', label: 'Invite members' },
      { key: 'members.manage', label: 'Change roles, deactivate & remove members' },
      { key: 'roles.manage', label: 'Create & edit roles' },
    ],
  },
  ...[
    ['crm', 'CRM (clients & leads)'],
    ['projects', 'Projects'],
    ['tasks', 'Tasks'],
    ['invoices', 'Invoices'],
    ['proposals', 'Proposals'],
    ['scheduling', 'Scheduling'],
    ['finance', 'Finance (expenses & budgets)'],
    ['inventory', 'Inventory'],
    ['hr', 'HR (employees & leave)'],
  ].map(([module, label]) => ({
    module,
    label,
    permissions: [
      { key: `${module}.view`, label: `View ${label.split(' (')[0].toLowerCase()}` },
      { key: `${module}.manage`, label: `Create, edit & delete ${label.split(' (')[0].toLowerCase()}` },
      // Without crm.all a member sees only the clients and deals they own (sales people).
      ...(module === 'crm' ? [{ key: 'crm.all', label: 'See every client & deal (otherwise only their own)' }] : []),
    ],
  })),
  {
    module: 'leaves',
    label: 'Leave approval',
    permissions: [
      { key: 'leaves.approve', label: 'Receive leave request emails & approve or reject leave' },
    ],
  },
  {
    module: 'attendance',
    label: 'Attendance',
    permissions: [
      { key: 'attendance.view', label: 'See everyone’s check-ins and check-outs' },
      { key: 'attendance.manage', label: 'Manage office networks (IP allowlist) & attendance settings' },
    ],
  },
  {
    module: 'payroll',
    label: 'Payroll & salary slips',
    permissions: [
      { key: 'payroll.view', label: 'See everyone’s salaries and salary slips' },
      { key: 'payroll.manage', label: 'Set salaries & payroll rules, generate and send salary slips' },
    ],
  },
  {
    module: 'documents',
    label: 'Documents & templates',
    permissions: [
      { key: 'documents.view', label: 'Open documents & templates and download them' },
      { key: 'documents.manage', label: 'Design templates, create, import, edit & delete documents' },
      { key: 'documents.send', label: 'Email documents (PDF + Word) to clients' },
    ],
  },
  {
    module: 'discussions',
    label: 'Daily discussions',
    permissions: [
      { key: 'discussions.view', label: 'View daily discussion points' },
      { key: 'discussions.manage', label: 'Choose the note-taker, edit any point & send summaries' },
    ],
  },
  {
    module: 'meetings',
    label: 'Zecroo Meet (video meetings)',
    // Every member can hold meetings and sees the ones they host or were invited to.
    permissions: [{ key: 'meetings.all', label: 'See every meeting in the organization, with recordings and transcripts' }],
  },
  {
    module: 'connect',
    label: 'Zecroo Connect (team chat)',
    // Every member can chat; this is for running the workspace.
    permissions: [
      { key: 'connect.manage', label: 'Connect settings & app updates; rename, archive or delete any channel and message' },
    ],
  },
  {
    module: 'reports',
    label: 'Reports',
    permissions: [{ key: 'reports.view', label: 'View & export reports' }],
  },
]

export const ALL_PERMISSIONS = PERMISSION_GROUPS.flatMap((g) => g.permissions.map((p) => p.key))

const ALL = new Set(ALL_PERMISSIONS)
export const isValidPermission = (key) => ALL.has(key)

const crud = (...modules) => modules.flatMap((m) => [`${m}.view`, `${m}.manage`])
const DOCUMENT_PERMISSIONS = ['documents.view', 'documents.manage', 'documents.send']

// Roles every new organization starts with. Only Owner is locked (isSystem);
// the rest are ordinary roles the organization can rename, edit or delete.
export const DEFAULT_ROLES = [
  {
    name: 'Owner',
    description: 'Full access, including billing. Cannot be changed.',
    isSystem: true,
    permissions: ALL_PERMISSIONS,
  },
  {
    name: 'Admin',
    description: 'Full access except billing.',
    // Leave requests go only to HR, Managers and the Owner, so Admin doesn't approve leave by default.
    permissions: ALL_PERMISSIONS.filter((p) => p !== 'billing.manage' && p !== 'leaves.approve'),
  },
  {
    name: 'HR',
    description: 'Manages people, leave and onboarding.',
    permissions: [
      'members.view',
      'members.invite',
      ...crud('hr', 'scheduling', 'tasks', 'discussions'),
      'leaves.approve',
      'attendance.view',
      'attendance.manage',
      ...DOCUMENT_PERMISSIONS,
      'payroll.view',
      'payroll.manage',
      'crm.view',
      'projects.view',
      'reports.view',
    ],
  },
  {
    name: 'Manager',
    description: 'Runs clients, projects and the team’s work.',
    permissions: [
      'members.view',
      ...crud('crm', 'projects', 'tasks', 'proposals', 'scheduling', 'discussions'),
      'crm.all',
      'meetings.all',
      'leaves.approve',
      'attendance.view',
      ...DOCUMENT_PERMISSIONS,
      'invoices.view',
      'inventory.view',
      'reports.view',
    ],
  },
  {
    name: 'Employee',
    description: 'Works on assigned projects and tasks.',
    permissions: ['crm.view', 'projects.view', ...crud('tasks'), 'scheduling.view', 'discussions.view'],
  },
]
