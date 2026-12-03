import { initEdgeStore } from "@edgestore/server";
import {
  createEdgeStoreNextHandler,
  type CreateContextOptions,
} from "@edgestore/server/adapters/next/app";
import { verifyAdmin } from "@/app/lib/admin-auth";

// EdgeStore context values must be strings.
type Context = {
  isAdmin: "true" | "false";
};

/**
 * Runs when the EdgeStore client initialises (page load). The admin_session cookie set by
 * /api/admin/login is what marks the visitor as an admin. The result is stored in an
 * encrypted EdgeStore cookie and checked on every upload/delete below.
 */
async function createContext({ req }: CreateContextOptions): Promise<Context> {
  const admin = await verifyAdmin(req);
  return { isAdmin: admin ? "true" : "false" };
}

const es = initEdgeStore.context<Context>().create();

const adminOnly = ({ ctx }: { ctx: Context }) => ctx.isAdmin === "true";

/**
 * This is the main router for the EdgeStore buckets.
 * Only logged-in admins may upload or delete files.
 */
const edgeStoreRouter = es.router({
  // For PDF worksheets
  worksheets: es.fileBucket().beforeUpload(adminOnly).beforeDelete(adminOnly),

  // For images and thumbnails
  images: es.imageBucket().beforeUpload(adminOnly).beforeDelete(adminOnly),

  // For videos (Mindstamp, etc.)
  videos: es.fileBucket().beforeUpload(adminOnly).beforeDelete(adminOnly),

  // For assessments and documents
  assessments: es.fileBucket().beforeUpload(adminOnly).beforeDelete(adminOnly),

  // For game assets
  games: es.fileBucket().beforeUpload(adminOnly).beforeDelete(adminOnly),

  // For general public files
  publicFiles: es.fileBucket().beforeUpload(adminOnly).beforeDelete(adminOnly),
});

const handler = createEdgeStoreNextHandler({
  router: edgeStoreRouter,
  createContext,
});

export { handler as GET, handler as POST };

/**
 * This type is used to create the type-safe client for the frontend.
 */
export type EdgeStoreRouter = typeof edgeStoreRouter;
