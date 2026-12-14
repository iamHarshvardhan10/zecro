/** A member as shown on the Team page (visible to every member). */
export type TeamMember = {
  id: string;
  name: string;
  email: string;
  role: { name: string; isSystem: boolean };
  reportsToId: string | null;
  designation: string | null;
  department: string | null;
  dateOfJoining: string | null; // "YYYY-MM-DD"
  monthsAtCompany: number | null;
  totalExperienceMonths: number | null;
  phone: string | null;
  location: string | null;
  bio: string | null;
  skills: string[];
  linkedinUrl: string | null;
};

/** One member with private details, which only the member and admins receive. */
export type TeamMemberDetail = TeamMember & {
  canSeePrivate: boolean;
  dateOfBirth?: string | null;
  emergencyContactName?: string | null;
  emergencyContactPhone?: string | null;
};

/** Settings → My profile. Experience is entered as years + months. */
export type MyProfileInput = {
  designation: string;
  department: string;
  dateOfJoining: string;
  experienceYears: number | null;
  experienceMonths: number | null;
  phone: string;
  location: string;
  bio: string;
  skills: string[];
  linkedinUrl: string;
  dateOfBirth: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
};

/** What an admin sets for any member on the Team page. */
export type TeamMemberAdminInput = {
  designation: string;
  department: string;
  dateOfJoining: string;
  reportsToId: string | null;
};
