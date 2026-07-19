let activeMcpCalls = 0;

export function getActiveMcpCalls(): number {
  return activeMcpCalls;
}

export async function trackMcpCall<T>(action: () => Promise<T>): Promise<T> {
  activeMcpCalls += 1;
  try {
    return await action();
  } finally {
    activeMcpCalls -= 1;
  }
}
