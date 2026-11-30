# Prints a process's memory footprint in MB: what Activity Monitor shows (resident + compressed + swapped + GPU),
# not RSS, which hides everything macOS has compressed or swapped out. Used by scripts/blender-guard.sh.
#   python3 scripts/footprint.py <pid>
import ctypes
import sys

RUSAGE_INFO_V0 = 0


class RusageInfoV0(ctypes.Structure):
    _fields_ = [("uuid", ctypes.c_uint8 * 16)] + [(f, ctypes.c_uint64) for f in (
        "user_time", "system_time", "pkg_idle_wkups", "interrupt_wkups", "pageins", "wired_size", "resident_size",
        "phys_footprint", "proc_start_abstime", "proc_exit_abstime")]


def footprint_mb(pid):
    info = RusageInfoV0()
    lib = ctypes.CDLL("/usr/lib/libproc.dylib")
    if lib.proc_pid_rusage(int(pid), RUSAGE_INFO_V0, ctypes.byref(info)) != 0:
        return None
    return info.phys_footprint // (1024 * 1024)


if __name__ == "__main__":
    mb = footprint_mb(sys.argv[1])
    if mb is None:
        sys.exit(1)
    print(mb)
