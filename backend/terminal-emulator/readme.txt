Run the terminal emulator from the project root. Node must be on PATH.

npm run simulate -- --turns 4 \
  --team alpha --x 10 --y 20 --speed 3 \
  --team bravo --x 0 --y 50 --speed 2 --will-get-lost \
  --team charlie --x 40 --y 40 --speed 1 --will-get-lost --lost-after 3

On start, the emulator clears every terminal. Reports, positions, visibility, and access history are removed before the first new report.
--base-url defaults to http://127.0.0.1:8787.
--turns is how many rounds the run lasts.
--interval-ms waits that long between turns. The default is 0, so every turn is posted immediately.
Each team needs --x, --y, and --speed.
--will-get-lost stops that team after one report.
--lost-after N stops it after N reports.
A team without either flag reports on every turn.
Each later report moves x and y by at most the speed, and stays inside 0 to 100.
The first report is the initial position.
