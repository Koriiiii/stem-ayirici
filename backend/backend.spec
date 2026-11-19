# PyInstaller spec – builds backend/dist/stem-backend/ (folder with stem-backend[.exe])
#   cd backend && pyinstaller backend.spec --noconfirm
from PyInstaller.utils.hooks import collect_data_files, collect_submodules

hidden = (
    collect_submodules("uvicorn")
    + collect_submodules("demucs")
    + collect_submodules("openunmix")
    + collect_submodules("app")
    + ["multipart", "python_multipart", "lameenc", "soundfile", "yaml", "einops", "julius"]
)
datas = (
    collect_data_files("demucs")          # remote/*.yaml (model definitions)
    + collect_data_files("imageio_ffmpeg")  # bundled ffmpeg binary
    + collect_data_files("soundfile")
)

a = Analysis(
    ["run_server.py"],
    pathex=["."],
    datas=datas,
    hiddenimports=hidden,
    excludes=["tkinter", "matplotlib", "IPython", "notebook", "pytest", "torch.utils.tensorboard"],
)
pyz = PYZ(a.pure)
exe = EXE(
    pyz,
    a.scripts,
    [],
    exclude_binaries=True,
    name="stem-backend",
    console=True,   # Electron starts it hidden (windowsHide); console keeps logging safe
    upx=False,
)
coll = COLLECT(exe, a.binaries, a.datas, name="stem-backend", upx=False)
