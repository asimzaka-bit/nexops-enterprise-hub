import {
  type ApiRequest,
  type ApiResponse,
  handleOptions,
  handlePostMaintenance,
  sendJson,
} from '../_maintenance.js';

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  const method = (req.method || 'POST').toUpperCase();
  if (method === 'OPTIONS') {
    handleOptions(res, 'POST, OPTIONS');
    return;
  }
  if (method === 'POST') {
    await handlePostMaintenance(req, res, true);
    return;
  }
  res.setHeader('Allow', 'POST, OPTIONS');
  sendJson(res, 405, { error: 'Method Not Allowed' });
}
