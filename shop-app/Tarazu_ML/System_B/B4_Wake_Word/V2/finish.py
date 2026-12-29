"""Adds what the app needs to run the speech model, and the chosen settings.  python finish.py <speech model> <model folder> <t1> <t2> <wait>"""
import sys, json, glob, shutil, onnxruntime as ort
K, M, a, b, w = sys.argv[1:6]; f = glob.glob(f"{K}/encoder-*.int8.onnx")[0]; s = ort.InferenceSession(f, providers=["CPUExecutionProvider"]); j = json.load(open(f"{M}/wake.json"))
j["memory"] = [[i.name, [1 if isinstance(d, str) else d for d in i.shape], int("int64" in i.type)] for i in s.get_inputs()[1:]]; j["threshold"] = [float(a), float(b)]; j["wait"] = int(w)
shutil.copy(f, f"{M}/speech_encoder.onnx"); json.dump(j, open(f"{M}/wake.json", "w"))
