export function hrToJSON(_d, ret) {
  ret.id = ret._id;
  delete ret._id;
  return ret;
}
