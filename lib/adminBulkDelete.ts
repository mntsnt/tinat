export interface AdminBulkDeleteTarget {
  id: string;
  name: string;
  email: string;
}

export interface AdminBulkDeleteResult extends AdminBulkDeleteTarget {
  success: boolean;
  error?: string;
}

async function getDeletionError(response: Response): Promise<string> {
  try {
    const payload: unknown = await response.json();
    if (
      typeof payload === "object" &&
      payload !== null &&
      "error" in payload &&
      typeof payload.error === "string"
    ) {
      return payload.error;
    }
  } catch {
    return `Deletion failed with HTTP ${response.status}; the server returned an unreadable error response.`;
  }

  return `Deletion failed with HTTP ${response.status}.`;
}

export async function deleteAdminUsersIndividually(
  users: AdminBulkDeleteTarget[],
  adminPassword: string,
  sendRequest: typeof fetch = fetch
): Promise<AdminBulkDeleteResult[]> {
  const results: AdminBulkDeleteResult[] = [];

  for (const user of users) {
    let response: Response;
    try {
      response = await sendRequest(
        `/api/admin/users/${encodeURIComponent(user.id)}`,
        {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ adminPassword }),
        }
      );
    } catch {
      results.push({
        ...user,
        success: false,
        error: "Could not reach the server. Check your connection and retry.",
      });
      continue;
    }

    if (response.ok) {
      results.push({ ...user, success: true });
    } else {
      results.push({
        ...user,
        success: false,
        error: await getDeletionError(response),
      });
    }
  }

  return results;
}
