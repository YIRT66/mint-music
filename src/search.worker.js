import { buildSearch } from "./searchIndex.mjs";
const dictionary = new Map();
let search;
self.onmessage = ({ data }) => {
  if (data.rows) {
    if (dictionary.size > 24000) dictionary.clear();
    search = buildSearch(data.rows, dictionary);
  } else {
    const { id, term, limit, fuzzy } = data;
    self.postMessage({
      id,
      ids: search(term, limit, fuzzy).map((row) => row.id),
    });
  }
};
