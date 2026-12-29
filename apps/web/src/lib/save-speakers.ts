import { api } from "./api";
import { withSpeakerEdits, type SpeakerEdits } from "./jumuah";
import { readRota } from "./schedule-utils";

/**
 * Saves typed Friday speakers. Two pages edit this list, so it adds to the list as it is now,
 * not as it was when the page opened.
 */
export async function saveSpeakers(mosqueId: string, edits: SpeakerEdits): Promise<void> {
  const { data } = await api.get(`/mosques/${mosqueId}/config`);
  await api.put(`/mosques/${mosqueId}/friday-rota`, {
    rota: withSpeakerEdits(readRota(data.data?.jumua), edits),
  });
}
