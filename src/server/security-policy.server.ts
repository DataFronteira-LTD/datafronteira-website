import type { Role } from "./auth.server";
import { getState } from "./state.server";

export type SecurityPolicy = {
  /** Which roles must use 2-step login: nobody, admins, admins+editors, or everyone. */
  require_2fa: "off" | "admin" | "editor" | "all";
  /** Email staff when their account signs in from a new browser. */
  signin_alerts: boolean;
};
export const SECURITY_DEFAULT: SecurityPolicy = { require_2fa: "off", signin_alerts: true };

export const securityPolicy = () => getState<SecurityPolicy>("security", SECURITY_DEFAULT);

export function roleNeeds2fa(policy: SecurityPolicy, role: Role) {
  if (policy.require_2fa === "all") return true;
  if (policy.require_2fa === "editor") return role === "admin" || role === "editor";
  if (policy.require_2fa === "admin") return role === "admin";
  return false;
}
