// Corrections where the data does not match Kastoria as it is. By OpenStreetMap id (Microsoft
// outlines have negative ids). Add to these lists rather than editing the data files.
export const FIXES = {
  // things that are mapped as buildings but are not there to see
  remove: new Set([
    906677556                // public toilets by the lakeside car park on Λεωφ. Κύκνων
  ]),
  // buildings whose height is wrong or missing, in floors
  floors: new Map([])
};
