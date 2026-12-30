// CLASS_LABEL values contain the HTML entity &mdash;
export const classLabel = (ck, dash = '-') => CLASS_LABEL[ck].replace(/&mdash;/g, dash);
export const percent = (value) => (value !== null && value !== undefined ? value + '%' : '—');
