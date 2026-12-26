/** CXD Connect is off unless the deployment turns it on. Off means every route answers 404. */
export function isConnectEnabled(): boolean {
  return process.env.CXD_CONNECT_ENABLED === 'true';
}
