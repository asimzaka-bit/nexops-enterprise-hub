import {
  type ApiRequest,
  type ApiResponse,
  handleGetMaintenance,
  handleOptions,
  handlePostMaintenance,
  sendJson,
} from './_maintenance.js';

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  const method = (req.method || 'GET').toUpperCase();
  if (method === 'OPTIONS') {
    handleOptions(res, 'GET, POST, OPTIONS');
    return;
  }
  if (method === 'GET') {
    await handleGetMaintenance(req, res);
    return;
  }
  if (method === 'POST') {
    await handlePostMaintenance(req, res, false);
    return;
  }
  res.setHeader('Allow', 'GET, POST, OPTIONS');
  sendJson(res, 405, { error: 'Method Not Allowed' });
}
