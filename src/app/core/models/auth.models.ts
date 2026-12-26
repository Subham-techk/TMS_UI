/** The four roles every company starts with. A company can add its own on the Roles & Permissions screen. */
export type UserRole = 'Admin' | 'Dispatcher' | 'Accountant' | 'Driver';

/** The signed-in user, as returned by the API. */
export interface AuthUser {
  id: string;
  fullName: string;
  email: string;
  /** Role name: a standard role or one the company created. It decides which menus open. */
  role: string;
  /** Optional: filled from the role when the API does not send it. */
  title: string;
  /** Optional: filled from the name when the API does not send it. */
  avatarInitials: string;
  /** For the Driver role: id of the driver master record this login belongs to. */
  linkedDriverId?: string;
  companyId?: string;
}
