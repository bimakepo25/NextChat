import fs from "fs";
import path from "path";
import { ID_MASKS } from "./id";

import { type BuiltinMask } from "./typing";

// Hanya preset Bahasa Indonesia; mask bawaan cn/tw/en tidak dipakai.
const BUILTIN_MASKS: Record<string, BuiltinMask[]> = {
  cn: [],
  tw: [],
  en: ID_MASKS,
};

const dirname = path.dirname(__filename);

fs.writeFile(
  dirname + "/../../public/masks.json",
  JSON.stringify(BUILTIN_MASKS, null, 4),
  function (error) {
    if (error) {
      console.error("[Build] failed to build masks", error);
    }
  },
);
