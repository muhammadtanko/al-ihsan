// Registered activities (outreach, training, visits …) with their reports and pictures.

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { http } from "../../lib/http";
import { useConsoleAuth } from "../auth/ConsoleAuthContext";

export interface ActivityFile {
  id: string;
  kind: "report" | "image";
  name: string;
  mime: string;
  size: number;
}

export interface Activity {
  id: string;
  title: string;
  category: string | null;
  date: string; // the day it took place (midnight UTC)
  location: string | null;
  description: string | null;
  createdBy: string;
  createdById: string | null;
  createdAt: string;
  files: ActivityFile[];
}

export const ACTIVITY_CATEGORIES = ["Outreach", "Sensitisation", "Training", "Meeting", "Monitoring visit", "Other"];

export interface Attachments {
  reports: File[];
  images: File[];
}

export interface NewActivity extends Attachments {
  title: string;
  date: string;
  category: string;
  location: string;
  description: string;
}

const KEY = ["console", "activities"] as const;

const toForm = (fields: Record<string, string>, { reports, images }: Attachments) => {
  const form = new FormData();
  Object.entries(fields).forEach(([name, value]) => form.set(name, value));
  reports.forEach((f) => form.append("reports", f));
  images.forEach((f) => form.append("images", f));
  return form;
};

export function useActivities() {
  const { screens } = useConsoleAuth();
  return useQuery({ queryKey: KEY, queryFn: () => http.get<Activity[]>("/activity"), enabled: screens.includes("activities") });
}

function useChange<T, R>(run: (input: T) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: run, onSuccess: () => qc.invalidateQueries({ queryKey: KEY }) });
}

export const useCreateActivity = () =>
  useChange(({ reports, images, ...fields }: NewActivity) => http.upload<Activity>("/activity", toForm(fields, { reports, images })));

export const useAddActivityFiles = () =>
  useChange(({ id, ...files }: Attachments & { id: string }) => http.upload<Activity>(`/activity/${id}/files`, toForm({}, files)));

export const useRemoveActivityFile = () =>
  useChange(({ id, fileId }: { id: string; fileId: string }) => http.delete<Activity>(`/activity/${id}/file/${fileId}`));

export const useDeleteActivity = () => useChange((id: string) => http.delete(`/activity/${id}`));
