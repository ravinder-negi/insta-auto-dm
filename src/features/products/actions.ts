"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { actionErr, actionOk, type ActionResult } from "@/lib/actions/result";
import { createClient } from "@/lib/supabase/server";
import { checkPlanLimit, checkProductPlanFeatures } from "@/lib/billing/limits";
import { isHttpUrl } from "@/lib/validation/fields";
import {
  formBoolean,
  optionalHttpUrlSchema,
  optionalNullableText,
  parseFormData,
  requiredText,
} from "@/lib/validation/zod";
import { CURRENCIES } from "./currencies";
import type { ProductFormInitialValues } from "@/features/products/components/ProductForm";

export type ProductFormState =
  | { error: string; code?: "PLAN_LIMIT_REACHED" }
  | { ok: true }
  | undefined;

interface ProductFields {
  name: string;
  description: string | null;
  image_url: string | null;
  image_urls: string[];
  product_url: string | null;
  cta_label: string | null;
  price: number | null;
  compare_at_price: number | null;
  currency: string;
  is_featured: boolean;
  is_active: boolean;
  is_sold_out: boolean;
}

function optionalPriceSchema(message: string) {
  return z
    .string()
    .optional()
    .transform((v) => {
      const trimmed = (v ?? "").trim();
      return trimmed ? Number(trimmed) : null;
    })
    .refine((v) => v === null || (Number.isFinite(v) && v >= 0), { message })
    .transform((v) => (v === null ? null : Math.round(v * 100) / 100));
}

const productFieldsSchema = z
  .object({
    name: requiredText("Product name is required."),
    description: optionalNullableText,
    image_url: optionalHttpUrlSchema("Product image must be an uploaded image."),
    image_urls: z.string().optional().transform((v) => (v ?? "").trim()),
    product_url: optionalHttpUrlSchema("Product URL must be a valid http:// or https:// link."),
    cta_label: optionalNullableText.transform((v) => (v ? v.slice(0, 40) : null)),
    price: optionalPriceSchema("Price must be a number of 0 or more."),
    compare_at_price: optionalPriceSchema("Original price must be a number of 0 or more."),
    currency: z
      .string()
      .optional()
      .transform((v) => {
        const upper = (v ?? "INR").trim().toUpperCase();
        return (CURRENCIES as readonly string[]).includes(upper) ? upper : "INR";
      }),
    is_featured: formBoolean,
    is_active: formBoolean,
    is_sold_out: formBoolean,
  })
  .superRefine((data, ctx) => {
    if (data.compare_at_price !== null) {
      if (data.price === null) {
        ctx.addIssue({
          code: "custom",
          path: ["compare_at_price"],
          message: "Enter a price when setting an original price.",
        });
      } else if (data.compare_at_price <= data.price) {
        ctx.addIssue({
          code: "custom",
          path: ["compare_at_price"],
          message: "Original price must be higher than the sale price.",
        });
      }
    }
  });

function readProductFields(
  formData: FormData
): { ok: true; fields: ProductFields } | { ok: false; error: string } {
  const parsed = parseFormData(productFieldsSchema, formData);
  if (!parsed.ok) return parsed;

  const { image_url: imageUrl, image_urls: imageUrlsRaw, ...rest } = parsed.data;

  let imageUrls: string[] = [];
  if (imageUrlsRaw) {
    try {
      const parsedUrls = JSON.parse(imageUrlsRaw);
      if (Array.isArray(parsedUrls)) {
        for (const item of parsedUrls) {
          const candidate = typeof item === "string" ? item.trim() : "";
          if (!candidate) continue;
          if (!isHttpUrl(candidate)) {
            return { ok: false, error: "Every product image must be an uploaded image." };
          }
          if (!imageUrls.includes(candidate)) {
            imageUrls.push(candidate);
          }
        }
      }
    } catch {
      return { ok: false, error: "Invalid product images payload." };
    }
  }
  if (imageUrls.length === 0 && imageUrl) {
    imageUrls = [imageUrl];
  }
  imageUrls = imageUrls.slice(0, 5);

  return {
    ok: true,
    fields: {
      ...rest,
      image_url: imageUrls[0] ?? null,
      image_urls: imageUrls,
    },
  };
}

async function createProductCore(formData: FormData): Promise<ProductFormState> {
  const parsed = readProductFields(formData);
  if (!parsed.ok) return { error: parsed.error };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not signed in." };

  const limitCheck = await checkPlanLimit(user.id, "products");
  if (!limitCheck.allowed) return { error: limitCheck.error, code: limitCheck.code };

  const featureCheck = await checkProductPlanFeatures(user.id, {
    is_featured: parsed.fields.is_featured,
  });
  if (!featureCheck.allowed) return { error: featureCheck.error, code: featureCheck.code };

  const { data: last } = await supabase
    .from("products")
    .select("position")
    .eq("profile_id", user.id)
    .order("position", { ascending: false })
    .limit(1)
    .maybeSingle();

  const { error } = await supabase.from("products").insert({
    profile_id: user.id,
    name: parsed.fields.name,
    description: parsed.fields.description,
    image_url: parsed.fields.image_url,
    image_urls: parsed.fields.image_urls,
    product_url: parsed.fields.product_url,
    cta_label: parsed.fields.cta_label,
    price: parsed.fields.price,
    compare_at_price: parsed.fields.compare_at_price,
    currency: parsed.fields.currency,
    is_featured: parsed.fields.is_featured,
    is_active: parsed.fields.is_active,
    is_sold_out: parsed.fields.is_sold_out,
    position: (last?.position ?? 0) + 1,
  });

  if (error) return { error: error.message };

  revalidatePath("/dashboard/products");
  return { ok: true };
}

/** Used by the "Add product" modal — reports success back so the modal can
 *  close itself instead of navigating away. */
export async function createProduct(
  _prevState: ProductFormState,
  formData: FormData
): Promise<ProductFormState> {
  return createProductCore(formData);
}

async function updateProductCore(id: string, formData: FormData): Promise<ProductFormState> {
  const parsed = readProductFields(formData);
  if (!parsed.ok) return { error: parsed.error };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not signed in." };

  const limitCheck = await checkPlanLimit(user.id, "products", { featureOnly: true });
  if (!limitCheck.allowed) return { error: limitCheck.error, code: limitCheck.code };

  const featureCheck = await checkProductPlanFeatures(user.id, {
    is_featured: parsed.fields.is_featured,
  });
  if (!featureCheck.allowed) return { error: featureCheck.error, code: featureCheck.code };

  const { error } = await supabase
    .from("products")
    .update({
      name: parsed.fields.name,
      description: parsed.fields.description,
      image_url: parsed.fields.image_url,
      image_urls: parsed.fields.image_urls,
      product_url: parsed.fields.product_url,
      cta_label: parsed.fields.cta_label,
      price: parsed.fields.price,
      compare_at_price: parsed.fields.compare_at_price,
      currency: parsed.fields.currency,
      is_featured: parsed.fields.is_featured,
      is_active: parsed.fields.is_active,
      is_sold_out: parsed.fields.is_sold_out,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id);

  if (error) return { error: error.message };

  revalidatePath("/dashboard/products");
  return { ok: true };
}

/** Used by the edit modal — reports success back instead of navigating away. */
export async function updateProduct(
  id: string,
  _prevState: ProductFormState,
  formData: FormData
): Promise<ProductFormState> {
  return updateProductCore(id, formData);
}

export async function deleteProduct(id: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.from("products").delete().eq("id", id);

  if (error) return actionErr(error.message);

  revalidatePath("/dashboard/products");
  return actionOk();
}

export async function deleteProducts(ids: string[]): Promise<ActionResult> {
  if (ids.length === 0) return actionOk();

  const supabase = await createClient();
  const { error } = await supabase.from("products").delete().in("id", ids);

  if (error) return actionErr(error.message);

  revalidatePath("/dashboard/products");
  return actionOk();
}

export async function toggleProductActive(id: string, isActive: boolean): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return actionErr("Not signed in.");

  const limitCheck = await checkPlanLimit(user.id, "products", { featureOnly: true });
  if (!limitCheck.allowed) return actionErr(limitCheck.error);

  const { error } = await supabase
    .from("products")
    .update({ is_active: isActive, updated_at: new Date().toISOString() })
    .eq("id", id);

  if (error) return actionErr(error.message);

  revalidatePath("/dashboard/products");
  return actionOk();
}

export async function toggleProductSoldOut(id: string, isSoldOut: boolean): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return actionErr("Not signed in.");

  const limitCheck = await checkPlanLimit(user.id, "products", { featureOnly: true });
  if (!limitCheck.allowed) return actionErr(limitCheck.error);

  const { error } = await supabase
    .from("products")
    .update({ is_sold_out: isSoldOut, updated_at: new Date().toISOString() })
    .eq("id", id);

  if (error) return actionErr(error.message);

  revalidatePath("/dashboard/products");
  return actionOk();
}

export async function toggleProductFeatured(id: string, isFeatured: boolean): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return actionErr("Not signed in.");

  const limitCheck = await checkPlanLimit(user.id, "products", { featureOnly: true });
  if (!limitCheck.allowed) return actionErr(limitCheck.error);

  if (isFeatured) {
    const featureCheck = await checkProductPlanFeatures(user.id, { is_featured: true });
    if (!featureCheck.allowed) return actionErr(featureCheck.error);
  }

  const { error } = await supabase
    .from("products")
    .update({ is_featured: isFeatured, updated_at: new Date().toISOString() })
    .eq("id", id);

  if (error) return actionErr(error.message);

  revalidatePath("/dashboard/products");
  return actionOk();
}

/** Persists a full drag-and-drop reorder: `orderedIds` is the new top-to-bottom order. */
export async function reorderProducts(orderedIds: string[]): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return actionErr("Not signed in.");

  const limitCheck = await checkPlanLimit(user.id, "products", { featureOnly: true });
  if (!limitCheck.allowed) return actionErr(limitCheck.error);

  const updates = await Promise.all(
    orderedIds.map((id, index) =>
      supabase
        .from("products")
        .update({ position: index })
        .eq("id", id)
        .eq("profile_id", user.id)
    )
  );

  const failed = updates.find((result) => result.error);
  if (failed?.error) return actionErr(failed.error.message);

  revalidatePath("/dashboard/products");
  return actionOk();
}

export interface ProductFormData {
  userId: string;
  initialValues?: ProductFormInitialValues;
}

/** Fetches the product's own data when editing — the modal isn't backed by a
 *  server-rendered page, so it fetches on mount instead. */
export async function getProductFormData(
  id?: string
): Promise<ProductFormData | { error: string; code?: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not signed in." };

  const limitCheck = await checkPlanLimit(user.id, "products", { featureOnly: Boolean(id) });
  if (!limitCheck.allowed) return { error: limitCheck.error, code: limitCheck.code };

  if (!id) {
    return { userId: user.id };
  }

  const { data: product } = await supabase
    .from("products")
    .select("name, description, image_url, image_urls, product_url, cta_label, price, compare_at_price, currency, is_featured, is_active, is_sold_out")
    .eq("id", id)
    .maybeSingle();

  if (!product) {
    return { error: "Product not found." };
  }

  return {
    userId: user.id,
    initialValues: {
      name: product.name,
      description: product.description,
      image_url: product.image_url,
      image_urls:
        Array.isArray(product.image_urls) && product.image_urls.length > 0
          ? product.image_urls
          : product.image_url
            ? [product.image_url]
            : [],
      product_url: product.product_url,
      cta_label: product.cta_label,
      price: product.price,
      compare_at_price: product.compare_at_price,
      currency: product.currency,
      is_featured: product.is_featured,
      is_active: product.is_active,
      is_sold_out: product.is_sold_out,
    },
  };
}
