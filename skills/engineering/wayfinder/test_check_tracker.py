import tempfile
import unittest
from pathlib import Path

from check_tracker import check


class TrackerTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.vault = Path(self.tmp.name)
        self.root = self.vault / 'notes'
        self.root.mkdir()
        self.write('Map', 'tags: [wayfinder/map]')

    def write(self, name, fm):
        (self.root / (name + '.md')).write_text(f'---\n{fm}\n---\n', encoding='utf-8')

    def ticket(self, order, state, blockers=()):
        text = f'tags: [wayfinder/task/{state}]\nmap: "[[notes/Map]]"\norder: {order}'
        if blockers:
            text += '\nblocked-by:\n' + '\n'.join(f'  - "[[notes/{n}|{n}]]"' for n in blockers)
        return text

    def run_check(self):
        return check(self.root, self.vault, self.root / 'Map.md')

    def test_every_blocker_orders_and_cycles(self):
        self.write('A', self.ticket(1, 'closed'))
        self.write('B', self.ticket(2, 'open', ['A', 'C']))
        errors, _ = self.run_check()
        self.assertTrue(any('missing or invalid link' in e for e in errors))
        self.write('C', self.ticket(3, 'open'))
        errors, result = self.run_check()
        self.assertFalse(errors)
        self.assertIn('C.md', result[0])
        self.write('C', self.ticket(2, 'closed'))
        self.assertTrue(any('duplicate order' in e for e in self.run_check()[0]))
        self.write('C', self.ticket(3, 'closed', ['B']))
        self.assertTrue(any('cycle' in e for e in self.run_check()[0]))
        self.write('C', self.ticket(3, 'closed'))
        errors, result = self.run_check()
        self.assertFalse(errors)
        self.assertTrue(result[0].endswith('ready'))

    def test_invalid_yaml_and_lifecycle(self):
        self.write('B', 'map: "[[notes/Map]]"\norder: 1\norder: 2')
        self.assertTrue(any('invalid YAML' in e for e in self.run_check()[0]))
        self.write('B', 'map: "[[notes/Map]]"\norder: 1\ntags: [wayfinder/task/open, wayfinder/task/closed]')
        self.assertTrue(any('exactly one lifecycle' in e for e in self.run_check()[0]))


if __name__ == '__main__':
    unittest.main()
