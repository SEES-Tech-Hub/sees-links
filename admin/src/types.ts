export type Role = 'owner' | 'admin';

export interface Me {
  email: string;
  role: Role;
}

export interface Link {
  slug: string;
  url: string;
  target: string;
  clicks: number;
  last_click: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  disabled: boolean;
}

export interface Person {
  email: string;
  role: Role;
  added_by: string | null;
  added_at: string | null;
}

export interface ApiErrorBody {
  error: string;
  message: string;
}
