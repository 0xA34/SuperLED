import { describe, expect, it } from 'vitest';
import { incidentsResponseSchema } from './api';
import { buildIncidents } from '@/mocks/db/seed-media';

describe('sự cố dashboard', () => {
  it('schema đọc được sự cố thực tế từ dữ liệu mock', () => {
    expect(() => incidentsResponseSchema.parse({ incidents: buildIncidents() })).not.toThrow();
  });
});
