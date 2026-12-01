import AsyncStorage from "@react-native-async-storage/async-storage";
import { ZodError } from "zod";

import { catalogResponseSchema, type Catalog } from "@shared/catalog";
import type { Lang } from "@shared/i18n/locales";
import { resourceDetailResponseSchema, resourceListResponseSchema } from "@shared/resources";

import { apiJson, ApiError } from "./api";

const CATALOG_CACHE_KEY = "ebook.catalog.v1";

export async function loadCatalog(): Promise<{ catalog: Catalog; offline: boolean }> {
  const cachedText = await AsyncStorage.getItem(CATALOG_CACHE_KEY);
  let cached: Catalog | null = null;
  if (cachedText) {
    try {
      cached = catalogResponseSchema.parse(JSON.parse(cachedText)).catalog;
    } catch (error) {
      if (!(error instanceof SyntaxError) && !(error instanceof ZodError)) throw error;
      await AsyncStorage.removeItem(CATALOG_CACHE_KEY);
    }
  }

  try {
    const response = catalogResponseSchema.parse(await apiJson<unknown>("/api/v1/catalog"));
    await AsyncStorage.setItem(CATALOG_CACHE_KEY, JSON.stringify(response));
    return { catalog: response.catalog, offline: false };
  } catch (error) {
    if (cached && (error instanceof ApiError || error instanceof TypeError)) return { catalog: cached, offline: true };
    throw error;
  }
}

export async function loadResources(subjectId: string, medium: Lang, categoryId?: string) {
  const query = new URLSearchParams({ subjectId, medium, ...(categoryId ? { categoryId } : {}) });
  return resourceListResponseSchema.parse(await apiJson<unknown>(`/api/v1/resources?${query}`)).items;
}

export async function loadResource(slug: string, medium: Lang) {
  const query = new URLSearchParams({ medium });
  return resourceDetailResponseSchema.parse(await apiJson<unknown>(`/api/v1/resources/${encodeURIComponent(slug)}?${query}`)).resource;
}
