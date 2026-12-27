// A tiny stand-in model, so the tests do not need the private trained file.
const all = (m) => Object.fromEntries(["fast", "regular", "sparse", "new", "incomplete"].map((g) => [g, m]));
export const fakeModel = { version: "test", trainedOn: "test", tuned: {}, edges: [], ranges: { "7:0": [-0.3, 0.3], "15:0": [-0.2, 0.2], "30:0": [-0.2, 0.2] }, use: { 7: all("ma28"), 15: all("ma28"), 30: all("ma28") } };
