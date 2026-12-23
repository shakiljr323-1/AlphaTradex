export type EnvHealthStatus = 'ok' | 'warning' | 'missing' | 'info';

export type EnvHealthCategory = 'email' | 'telegram' | 'auth' | 'optional';

export type EnvHealthSource = 'env' | 'database' | 'both' | 'live' | 'default' | 'none';

export interface EnvHealthCheckItem {
  key: string;
  label: string;
  category: EnvHealthCategory;
  required: boolean;
  status: EnvHealthStatus;
  source: EnvHealthSource;
  summary: string;
  fixHint: string;
  checkedLive?: boolean;
}

export interface EnvHealthReport {
  checkedAtIso: string;
  runtime: 'node-express' | 'cloudflare-pages' | 'static-fallback';
  overallStatus: 'healthy' | 'degraded' | 'critical';
  summary: {
    readyCount: number;
    warningCount: number;
    missingCount: number;
    totalCount: number;
    criticalMissing: string[];
  };
  items: EnvHealthCheckItem[];
  missingEnvTemplate: string;
}
