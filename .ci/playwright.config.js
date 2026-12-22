module.exports = {
  testDir: '.', timeout: 30000, reporter: 'list',
  use: { baseURL: 'http://127.0.0.1:4173' },
  webServer: { command: 'python3 -m http.server 4173 --bind 127.0.0.1 --directory ..', url: 'http://127.0.0.1:4173', reuseExistingServer: false },
};
