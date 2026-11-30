# Checks a scene file Opus wrote (projects/<id>/draw/scene-NN.py) before it is ever run: it may only use the scene
# kit and plain Python, never files, the system, other modules or Blender's operators. Also checks it is a scene
# (`def scene(k):` returning its sounds) and names only the script's cast. Runs with any Python 3:
#   python3 blender/safety.py <scene.py> [cast,names]   → prints problems, one per line; exit 1 if any.
import ast
import sys

ALLOWED_IMPORTS = {"kit", "math", "random"}
# Names and attributes that reach outside the scene: the filesystem, processes, Python's internals, Blender's
# operators (which can save, delete or quit) and the kit modules' own imports (geo.os, geo.bpy …).
BANNED = {
    "open", "exec", "eval", "compile", "__import__", "globals", "locals", "vars", "input", "breakpoint", "help", "exit", "quit",
    "getattr", "setattr", "delattr", "os", "sys", "subprocess", "shutil", "pathlib", "importlib", "builtins", "socket", "urllib",
    "bpy", "ops", "system", "popen", "remove", "unlink", "rmdir", "rmtree", "rename", "write", "read_text", "write_text",
    "write_bytes", "filepath", "save_as_mainfile", "save_mainfile", "open_mainfile", "quit_blender", "modules", "loader", "spec",
    "json", "np", "numpy", "mnoise", "noise", "time",
}


def check(src, cast=None):
    out = []
    try:
        tree = ast.parse(src)
    except SyntaxError as e:
        return [f"it doesn't parse: {e.msg} (line {e.lineno})"]
    has_scene = False
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for a in node.names:
                if a.name.split(".")[0] not in ALLOWED_IMPORTS:
                    out.append(f"line {node.lineno}: it imports {a.name}; only kit, math and random are allowed")
        elif isinstance(node, ast.ImportFrom):
            if (node.module or "").split(".")[0] not in ALLOWED_IMPORTS or node.level:
                out.append(f"line {node.lineno}: it imports from {node.module}; only kit, math and random are allowed")
        elif isinstance(node, ast.Name) and node.id in BANNED:
            out.append(f"line {node.lineno}: it uses {node.id}, which a scene may not touch")
        elif isinstance(node, ast.Attribute) and (node.attr in BANNED or node.attr.startswith("_")):
            out.append(f"line {node.lineno}: it uses .{node.attr}, which a scene may not touch")
        elif isinstance(node, (ast.Global, ast.Nonlocal)):
            out.append(f"line {node.lineno}: no global or nonlocal")
        elif isinstance(node, ast.FunctionDef) and node.name == "scene" and len(node.args.args) == 1:
            has_scene = True
        elif cast is not None and isinstance(node, ast.Call) and isinstance(node.func, ast.Attribute) and node.func.attr == "cast":
            if node.args and isinstance(node.args[0], ast.Constant) and node.args[0].value not in cast:
                out.append(f"line {node.lineno}: k.cast(\"{node.args[0].value}\"), but the cast is only {', '.join(cast)}")
            elif not node.args or not isinstance(node.args[0], ast.Constant):
                out.append(f"line {node.lineno}: k.cast() needs a cast name written out, like k.cast(\"{(cast or ['owner'])[0]}\")")
        elif isinstance(node, ast.While):
            out.append(f"line {node.lineno}: no while loops (a scene must always finish); use for loops over ranges")
    if not has_scene:
        out.append("it has no `def scene(k):` (the one function the build calls)")
    return list(dict.fromkeys(out))


if __name__ == "__main__":
    problems = check(open(sys.argv[1]).read(), sys.argv[2].split(",") if len(sys.argv) > 2 and sys.argv[2] else None)
    for p in problems:
        print(p)
    sys.exit(1 if problems else 0)
