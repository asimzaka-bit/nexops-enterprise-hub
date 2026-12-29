import {
  type ApiRequest,
  type ApiResponse,
  handleAuthSession,
  handleOptions,
  sendJson,
} from '../_maintenance.js';

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  const method = (req.method || 'POST').toUpperCase();
  if (method === 'OPTIONS') {
    handleOptions(res, 'POST, OPTIONS');
    return;
  }
  if (method === 'POST') {
    await handleAuthSession(req, res);
    return;
  }
  res.setHeader('Allow', 'POST, OPTIONS');
  sendJson(res, 405, { error: 'Method Not Allowed' });
}
