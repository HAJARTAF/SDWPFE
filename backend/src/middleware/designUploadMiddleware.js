import multer from "multer";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const UPLOAD_TMP = path.join(__dirname, "../../uploads/tmp");

if (!fs.existsSync(UPLOAD_TMP)) {
  fs.mkdirSync(UPLOAD_TMP, { recursive: true });
}

const storage = multer.diskStorage({
  destination(_req, _file, cb) {
    cb(null, UPLOAD_TMP);
  },
  filename(_req, file, cb) {
    cb(null, `${Date.now()}-${file.originalname.replace(/[^a-zA-Z0-9._-]/g, "_")}`);
  },
});

export const designProjectFileUpload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 },
});
