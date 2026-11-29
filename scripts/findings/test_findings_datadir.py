"""DATA_DIR rules and file loading for scripts/findings (exit codes 0 / 1 / 2, nothing on stdout on error).

Synthetic data only, written to temp folders outside the repository.
"""
import io
import os
import subprocess
import sys
import unittest
from pathlib import Path

_HERE = str(Path(__file__).resolve().parent)
if _HERE not in sys.path:
    sys.path.insert(0, _HERE)
import common  # noqa: E402
import run_all  # noqa: E402
import synthetic as syn  # noqa: E402

FINDINGS = Path(_HERE)
REPO = common.REPO_ROOT


def run_env(env):
    out, err = io.StringIO(), io.StringIO()
    code = common.main(run_all.SECTIONS, env=env, out=out, err=err)
    return code, out.getvalue(), err.getvalue()


class DataDirRules(unittest.TestCase):
    def assert_config_error(self, env):
        code, out, err = run_env(env)
        self.assertEqual(code, 2, err)
        self.assertEqual(out, "")
        self.assertTrue(err.startswith("findings: "), err)
        return err

    def test_unset(self):
        self.assertIn("not set", self.assert_config_error({}))

    def test_blank_and_whitespace(self):
        for raw in ("", "   ", "\t\n"):
            with self.subTest(raw=repr(raw)):
                self.assert_config_error({"DATA_DIR": raw})

    def test_not_a_folder(self):
        with syn.TempFolder() as folder:
            f = folder / "summary.json"
            f.write_text("{}", encoding="utf-8")
            self.assertIn("not a folder", self.assert_config_error({"DATA_DIR": str(f)}))
            self.assert_config_error({"DATA_DIR": str(folder / "missing-folder")})

    def test_inside_the_repository(self):
        for path in (REPO, REPO / "scripts", FINDINGS, REPO / "profile"):
            with self.subTest(path=path.name):
                self.assertIn("inside this repository", self.assert_config_error({"DATA_DIR": str(path)}))

    def test_inside_the_repository_via_dotdot_or_trailing_slash(self):
        for raw in (f"{FINDINGS}/../findings", f"{REPO}/", f"{REPO}/scripts/./"):
            with self.subTest(raw=raw):
                self.assert_config_error({"DATA_DIR": raw})

    def test_inside_the_repository_via_symlink(self):
        with syn.TempFolder() as folder:
            link = folder / "looks-outside"
            os.symlink(FINDINGS, link)
            self.assertIn("inside this repository", self.assert_config_error({"DATA_DIR": str(link)}))

    def test_inside_the_repository_spelled_in_other_letter_case(self):
        # macOS volumes are usually case-insensitive and Path.resolve() keeps the spelling it was given,
        # so ".../AGENTF/scripts" is the repo's scripts folder but is not recognised as inside the repo.
        # (On a case-sensitive file system the variant does not exist and data_dir refuses it anyway.)
        variant = REPO.parent / REPO.name.swapcase() / "scripts"
        with self.assertRaises(common.ConfigError):
            common.data_dir({"DATA_DIR": str(variant)})

    def test_folder_without_json_files(self):
        with syn.TempFolder() as folder:
            self.assertIn("none of the six", self.assert_config_error({"DATA_DIR": str(folder)}))

    def test_folder_with_only_unrelated_json(self):
        with syn.TempFolder() as folder:
            (folder / "notes.json").write_text("{}", encoding="utf-8")
            (folder / "summary.JSON.bak").write_text("{}", encoding="utf-8")
            self.assert_config_error({"DATA_DIR": str(folder)})

    def test_valid_folder_exits_0(self):
        with syn.TempFolder() as folder:
            syn.write(syn.rich(), folder)
            code, out, err = run_env({"DATA_DIR": str(folder)})
            self.assertEqual(code, 0, err)
            self.assertEqual(err, "")
            self.assertTrue(out.startswith("== Expected values =="))
            self.assertTrue(out.endswith("\n"))
            self.assertEqual(out.count("== "), len(run_all.SECTIONS))

    def test_one_file_present_is_enough(self):
        with syn.TempFolder() as folder:
            syn.write({"accounts": syn.rich()["accounts"]}, folder)
            code, out, err = run_env({"DATA_DIR": str(folder)})
            self.assertEqual(code, 0, err)
            self.assertIn("[summary.unexpected] summary.json missing or not an object: ", out)
            self.assertIn("[accounts.q1] Accounts in accounts.json: 10", out)

    def test_run_all_main_wrapper(self):
        out, err = io.StringIO(), io.StringIO()
        self.assertEqual(run_all.main(env={}, out=out, err=err), 2)
        self.assertEqual(out.getvalue(), "")
        with syn.TempFolder() as folder:
            syn.write(syn.rich(), folder)
            out = io.StringIO()
            self.assertEqual(run_all.main(env={"DATA_DIR": str(folder)}, out=out, err=io.StringIO()), 0)
            self.assertIn("== NOTES.md extra questions ==", out.getvalue())


class BrokenFiles(unittest.TestCase):
    def run_with(self, stem, raw):
        with syn.TempFolder() as folder:
            syn.write(syn.rich(), folder)
            (folder / f"{stem}.json").write_bytes(raw)
            return run_env({"DATA_DIR": str(folder)})

    def test_invalid_json_exits_2_and_prints_nothing(self):
        for stem in common.FILES:
            for raw in (b'{"name": "Qzv secret partner", ', b"", b"not json at all", b"\xff\xfe\x00\x01"):
                with self.subTest(stem=stem, raw=raw[:12]):
                    code, out, err = self.run_with(stem, raw)
                    self.assertEqual(code, 2, err)
                    self.assertEqual(out, "")
                    self.assertIn(f"could not read or parse {stem}.json", err)
                    self.assertNotIn(syn.CANARY, err.lower())

    def test_valid_json_of_the_wrong_shape_is_not_a_config_error(self):
        for stem in common.FILES:
            for raw in (b"null", b"42", b'"text"', b"{}" if stem != "summary" else b"[]"):
                with self.subTest(stem=stem, raw=raw):
                    code, out, err = self.run_with(stem, raw)
                    self.assertEqual(code, 0, err)
                    self.assertNotIn("error:", out)
                    self.assertRegex(out, rf"\.unexpected\] {stem}\.json (missing|is not a list)")


class CommandLine(unittest.TestCase):
    """The scripts as Otobong runs them: python3 -I scripts/findings/<name>.py with DATA_DIR set."""

    def run_script(self, name, data_dir=None):
        env = {k: v for k, v in os.environ.items() if k != "DATA_DIR"}
        if data_dir is not None:
            env["DATA_DIR"] = str(data_dir)
        with syn.TempFolder() as cwd:
            p = subprocess.run([sys.executable, "-I", "-B", str(FINDINGS / name)], env=env, cwd=cwd,
                               capture_output=True, text=True, timeout=120)
        return p.returncode, p.stdout, p.stderr

    def test_run_all_with_isolated_mode(self):
        with syn.TempFolder() as folder:
            syn.write(syn.rich(), folder)
            code, out, err = self.run_script("run_all.py", folder)
        self.assertEqual(code, 0, err)
        self.assertNotIn(syn.CANARY, out.lower())
        self.assertIn("[summary.q2] Gap equals extra versions: yes", out)

    def test_each_module_script(self):
        titles = dict((fn.__module__, title) for title, fn in run_all.SECTIONS)
        with syn.TempFolder() as folder:
            syn.write(syn.rich(), folder)
            for module, title in titles.items():
                with self.subTest(script=module):
                    code, out, err = self.run_script(f"{module}.py", folder)
                    self.assertEqual(code, 0, err)
                    self.assertTrue(out.startswith(f"== {title} =="), out[:80])
                    self.assertNotIn(syn.CANARY, out.lower())

    def test_unset_data_dir_exits_2_with_empty_stdout(self):
        code, out, err = self.run_script("run_all.py")
        self.assertEqual(code, 2)
        self.assertEqual(out, "")
        self.assertIn("DATA_DIR is not set", err)

    def test_data_dir_inside_repo_exits_2(self):
        code, out, err = self.run_script("summary.py", REPO)
        self.assertEqual(code, 2)
        self.assertEqual(out, "")


if __name__ == "__main__":
    unittest.main()
