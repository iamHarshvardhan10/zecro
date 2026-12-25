import { ApiError, request } from "@/lib/api";
import type {
  AdminAccount,
  AdminHealth,
  AdminLogEntry,
  AdminOrganizationDetail,
  AdminOrganizationList,
  AdminOverview,
  OrganizationView,
} from "@/types/admin";

/** Reads from the admin panel's API; an ended session goes back to its sign-in page. */
async function get<T>(path: string): Promise<T> {
  try {
    return await request<T>("GET", `/admin${path}`);
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) window.location.replace("/admin/login");
    throw err;
  }
}

export const adminApi = {
  login: (email: string, password: string, code: string) =>
    request<{ admin: AdminAccount }>("POST", "/admin/login", { email, password, code }),
  logout: () => request<void>("POST", "/admin/logout"),
  me: () => get<{ admin: AdminAccount }>("/me").then((r) => r.admin),
  overview: () => get<AdminOverview>("/overview"),
  organizations: (q: { q: string; plan: string; view: OrganizationView; page: number }) =>
    get<AdminOrganizationList>(
      `/organizations?${new URLSearchParams({ ...(q.q ? { q: q.q } : {}), ...(q.plan ? { plan: q.plan } : {}), view: q.view, page: String(q.page) })}`,
    ),
  organization: (id: string) => get<AdminOrganizationDetail>(`/organizations/${encodeURIComponent(id)}`),
  health: () => get<AdminHealth>("/health"),
  log: () => get<{ entries: AdminLogEntry[] }>("/log").then((r) => r.entries),
};
