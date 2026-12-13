// Documents shared with staff: everyone, or selected people.

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { http } from "../../lib/http";
import { useConsoleAuth } from "../auth/ConsoleAuthContext";

export const DOCUMENT_CATEGORIES = ["Policy", "Form", "Contract", "Training", "Report", "Other"] as const;
export type DocumentCategory = (typeof DOCUMENT_CATEGORIES)[number];
export type Audience = "everyone" | "selected";

export interface DocumentFile {
  id: string;
  name: string;
  mime: string;
  size: number;
}

export interface StaffDocument {
  id: string;
  title: string;
  description: string | null;
  category: DocumentCategory;
  audience: Audience;
  uploadedBy: string;
  uploadedById: string | null;
  createdAt: string;
  updatedAt: string;
  files: DocumentFile[];
  sharedWithCount: number | null; // for a selected audience
  recipients: { id: string; name: string; role: string }[]; // only for people who manage the document
  canManage: boolean;
}

export interface Person {
  id: string;
  name: string;
  role: string;
  title: string;
  dept: string;
}

const KEY = ["console", "documents"] as const;

export function useDocuments() {
  const { screens } = useConsoleAuth();
  return useQuery({ queryKey: KEY, queryFn: () => http.get<StaffDocument[]>("/document"), enabled: screens.includes("documents") });
}

// The staff a document can be shared with (for people who upload).
export function usePeople(enabled: boolean) {
  return useQuery({ queryKey: [...KEY, "people"], queryFn: () => http.get<Person[]>("/document/people"), enabled, staleTime: 60_000 });
}

export interface DocumentInput {
  title: string;
  description: string;
  category: DocumentCategory;
  audience: Audience;
  recipientIds: string[];
}

function useChange<T, R>(run: (input: T) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: run, onSuccess: () => qc.invalidateQueries({ queryKey: KEY }) });
}

export const useUploadDocument = () =>
  useChange(({ files, recipientIds, ...fields }: DocumentInput & { files: File[] }) => {
    const form = new FormData();
    Object.entries(fields).forEach(([k, v]) => form.set(k, v));
    form.set("recipientIds", JSON.stringify(recipientIds));
    files.forEach((f) => form.append("files", f));
    return http.upload<StaffDocument>("/document", form);
  });

export const useUpdateDocument = () =>
  useChange(({ id, ...body }: Partial<DocumentInput> & { id: string }) => http.patch<StaffDocument>(`/document/${id}`, body));

export const useDeleteDocument = () => useChange((id: string) => http.delete(`/document/${id}`));
