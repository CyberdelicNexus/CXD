/**
 * Who can use CXD Connect, from CXD_CONNECT_ACCESS:
 *   unset or empty      nobody (every route answers 404)
 *   id or id,id,...     only those accounts
 *   everyone            every signed-in member
 * Anything else matches no account, so a typo keeps it closed.
 */
const setting = () => (process.env.CXD_CONNECT_ACCESS ?? '').trim().toLowerCase();

export function isConnectEnabled(): boolean {
  return setting() !== '';
}

export function canUseConnect(userId: string): boolean {
  const access = setting();
  return access === 'everyone' || access.split(',').some((id) => id.trim() === userId.toLowerCase());
}
