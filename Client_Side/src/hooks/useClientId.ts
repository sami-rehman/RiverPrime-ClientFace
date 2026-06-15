export function getClientId(): string {
  try {
    const raw = localStorage.getItem('client_data');
    if (!raw) return '';
    const data = JSON.parse(raw);
    return data?.id ?? data?.client_id ?? data?.clientId ?? '';
  } catch {
    return '';
  }
}
