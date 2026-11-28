"""code() must not print long integers in clear: a bank account or phone number stored as an int would leak."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import common as c  # noqa: E402


class LongIntegers(unittest.TestCase):
    def test_short_integers_print_in_clear(self):
        for n in (0, 7, 4400, 6855, 1770, 999999, -12):
            self.assertEqual(c.code(n), str(n))

    def test_integers_with_seven_or_more_digits_print_as_shape(self):
        for n in (1234567, 532013000, 4930123456789, -10000000):
            out = c.code(n)
            self.assertTrue(out.startswith("shape:"), out)
            self.assertNotIn(str(abs(n)), out)


if __name__ == "__main__":
    unittest.main()
