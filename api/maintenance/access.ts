import {
  type ApiRequest,
  type ApiResponse,
  handleGetMaintenanceAccess,
  handleOptions,
  sendJson,
} from '../_maintenance.js';

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  const method = (req.method || 'GET').toUpperCase();
  if (method === 'OPTIONS') {
    handleOptions(res, 'GET, OPTIONS');
    return;
  }
  if (method === 'GET') {
    await handleGetMaintenanceAccess(req, res);
    return;
  }
  res.setHeader('Allow', 'GET, OPTIONS');
  sendJson(res, 405, { error: 'Method Not Allowed' });
}
