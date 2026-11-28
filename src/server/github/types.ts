export interface GhRun {
  id: number;
  name: string;
  display_title?: string;
  status: string;
  conclusion: string | null;
  html_url: string;
  run_number: number;
  event: string;
  actor: { login: string };
  created_at: string;
  updated_at: string;
  run_started_at?: string;
}

export interface GhJob {
  id: number;
  name: string;
  status: string;
  conclusion: string | null;
  steps: { name: string; status: string; conclusion: string | null; number: number }[];
}

export interface GhArtifact {
  id: number;
  name: string;
  size_in_bytes: number;
  expired: boolean;
  expires_at: string | null;
  archive_download_url: string;
}
