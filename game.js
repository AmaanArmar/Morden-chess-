const boardEl = document.getElementById("board");
const rankLabels = document.getElementById("rankLabels");
const fileLabels = document.getElementById("fileLabels");
const statusText = document.getElementById("statusText");
const moveLog = document.getElementById("moveLog");
const alphaCard = document.getElementById("alphaCard");
const bravoCard = document.getElementById("bravoCard");
const modal = document.getElementById("modal");
const modalTitle = document.getElementById("modalTitle");

const icons = {
  k: "🎖️", q: "🛩️", r: "🛡️", b: "🚁", n: "🚙", p: "🪖"
};
const names = {
  k: "Commander — 1 square straight",
  q: "Drone — 1–3 squares in any direction, blocked by units",
  r: "Artillery — exactly 2 squares straight, blocked by units",
  b: "Chopper — 2 squares diagonally; flies over units",
  n: "Scout — 2 squares straight; can leap over units",
  p: "Infantry — 1 square forward or sideways; captures diagonally forward; can advance 2 from its start"
};
const files = ["a", "b", "c", "d", "e", "f", "g", "h"];

let board, turn, selected, legalMoves, lastMove, moveHistory, gameOver;

function initialBoard() {
  const empty = () => Array(8).fill(null);
  const b = Array.from({ length: 8 }, empty);
  const order = ["r", "n", "b", "q", "k", "b", "n", "r"];
  for (let c = 0; c < 8; c++) {
    b[0][c] = { type: order[c], color: "bravo", moved: false };
    b[1][c] = { type: "p", color: "bravo", moved: false };
    b[6][c] = { type: "p", color: "alpha", moved: false };
    b[7][c] = { type: order[c], color: "alpha", moved: false };
  }
  return b;
}

function resetGame() {
  board = initialBoard();
  turn = "alpha";
  selected = null;
  legalMoves = [];
  lastMove = null;
  moveHistory = [];
  gameOver = false;
  modal.hidden = true;
  moveLog.innerHTML = '<div class="log-empty">Awaiting first deployment</div>';
  updateStatus();
  render();
}

function updateStatus() {
  const label = turn === "alpha" ? "ALPHA TEAM TURN" : "BRAVO TEAM TURN";
  statusText.textContent = label;
  alphaCard.classList.toggle("active", turn === "alpha");
  bravoCard.classList.toggle("active", turn === "bravo");
}

function render() {
  boardEl.innerHTML = "";
  const checkedKing = findKing(turn) && isInCheck(turn) ? findKing(turn) : null;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const sq = document.createElement("button");
      sq.className = `square ${(r + c) % 2 ? "dark" : "light"}`;
      sq.dataset.row = r;
      sq.dataset.col = c;
      sq.setAttribute("aria-label", `${files[c]}${8 - r}`);
      if (selected && selected.r === r && selected.c === c) sq.classList.add("selected");
      if (lastMove && ((lastMove.from.r === r && lastMove.from.c === c) || (lastMove.to.r === r && lastMove.to.c === c))) sq.classList.add("last");
      if (legalMoves.some(m => m.r === r && m.c === c)) sq.classList.add(board[r][c] ? "capture" : "legal");
      if (checkedKing && checkedKing.r === r && checkedKing.c === c) sq.classList.add("check");

      const piece = board[r][c];
      if (piece) {
        const span = document.createElement("span");
        span.className = `piece ${piece.color}`;
        span.textContent = icons[piece.type];
        span.title = `${piece.color === "alpha" ? "Alpha" : "Bravo"} ${names[piece.type]}`;
        sq.appendChild(span);
      }
      sq.addEventListener("click", () => handleSquare(r, c));
      boardEl.appendChild(sq);
    }
  }

  rankLabels.innerHTML = "";
  for (let r = 0; r < 8; r++) {
    const span = document.createElement("span");
    span.textContent = 8 - r;
    rankLabels.appendChild(span);
  }
  fileLabels.innerHTML = "";
  files.forEach(f => {
    const span = document.createElement("span");
    span.textContent = f.toUpperCase();
    fileLabels.appendChild(span);
  });
}

function handleSquare(r, c) {
  if (gameOver) return;
  const piece = board[r][c];
  if (selected) {
    const move = legalMoves.find(m => m.r === r && m.c === c);
    if (move) {
      makeMove(selected, move);
      return;
    }
  }
  if (piece && piece.color === turn) {
    selected = { r, c };
    legalMoves = getLegalMoves(r, c);
  } else {
    selected = null;
    legalMoves = [];
  }
  render();
}

function makeMove(from, move) {
  const piece = board[from.r][from.c];
  const captured = board[move.r][move.c];
  const notationFrom = `${files[from.c]}${8 - from.r}`;
  const notationTo = `${files[move.c]}${8 - move.r}`;

  board[move.r][move.c] = piece;
  board[from.r][from.c] = null;
  piece.moved = true;

  if (piece.type === "p" && (move.r === 0 || move.r === 7)) {
    piece.type = "q";
  }

  lastMove = { from: { r: from.r, c: from.c }, to: { r: move.r, c: move.c } };
  moveHistory.push({ turn, from: notationFrom, to: notationTo, captured: !!captured });
  renderMoveLog(captured);

  selected = null;
  legalMoves = [];
  turn = turn === "alpha" ? "bravo" : "alpha";

  updateStatus();
  render();
  checkGameEnd();
}

function renderMoveLog(captured) {
  if (moveHistory.length === 1) moveLog.innerHTML = "";
  const move = moveHistory[moveHistory.length - 1];
  const row = document.createElement("div");
  row.className = "log-row";
  row.innerHTML = `<span class="turn">${String(moveHistory.length).padStart(2, "0")}</span><strong>${move.from} — ${move.to}</strong><span class="${captured ? "capture" : ""}">${captured ? "HIT" : "MOVE"}</span>`;
  moveLog.prepend(row);
}

function getLegalMoves(r, c) {
  const piece = board[r][c];
  if (!piece) return [];
  const moves = getPseudoMoves(r, c);
  return moves.filter(move => {
    const snapshot = cloneBoard();
    const moved = snapshot[r][c];
    snapshot[move.r][move.c] = moved;
    snapshot[r][c] = null;
    return !isInCheckOn(piece.color, snapshot);
  });
}

function getPseudoMoves(r, c) {
  const piece = board[r][c];
  const moves = [];
  const add = (rr, cc, extra = {}) => {
    if (rr < 0 || rr > 7 || cc < 0 || cc > 7) return false;
    const target = board[rr][cc];
    if (!target) { moves.push({ r: rr, c: cc, ...extra }); return true; }
    if (target.color !== piece.color && target.type !== "k") moves.push({ r: rr, c: cc, ...extra });
    return false;
  };

  if (piece.type === "p") {
    const dir = piece.color === "alpha" ? -1 : 1;
    const start = piece.color === "alpha" ? 6 : 1;
    if (r + dir >= 0 && r + dir < 8 && !board[r + dir][c]) {
      moves.push({ r: r + dir, c });
      if (r === start && !board[r + 2 * dir][c]) moves.push({ r: r + 2 * dir, c });
    }
    for (const dc of [-1, 1]) {
      const cc = c + dc;
      if (cc >= 0 && cc < 8 && !board[r][cc]) moves.push({ r, c: cc });
      const rr = r + dir;
      if (rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && board[rr][cc] && board[rr][cc].color !== piece.color && board[rr][cc].type !== "k") {
        moves.push({ r: rr, c: cc });
      }
    }
  }

  if (piece.type === "n") {
    for (const [dr, dc] of [[-2,0],[2,0],[0,-2],[0,2]]) add(r + dr, c + dc);
  }

  if (piece.type === "b") {
    for (const [dr, dc] of [[-2,-2],[-2,2],[2,-2],[2,2]]) add(r + dr, c + dc);
  }

  if (piece.type === "r" || piece.type === "q") {
    const directions = [[-1,0],[1,0],[0,-1],[0,1]];
    if (piece.type === "q") directions.push([-1,-1],[-1,1],[1,-1],[1,1]);
    for (const [dr, dc] of directions) {
      if (piece.type === "r") {
        if (!board[r + dr]?.[c + dc]) add(r + 2 * dr, c + 2 * dc);
      } else {
        for (let distance = 1; distance <= 3; distance++) {
          if (!add(r + dr * distance, c + dc * distance)) break;
        }
      }
    }
  }

  if (piece.type === "k") {
    for (const [dr, dc] of [[-1,0],[1,0],[0,-1],[0,1]]) add(r + dr, c + dc);
  }
  return moves;
}

function cloneBoard() {
  return board.map(row => row.map(piece => piece ? { ...piece } : null));
}

function findKing(color) {
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    if (board[r][c]?.type === "k" && board[r][c].color === color) return { r, c };
  }
  return null;
}

function isInCheck(color) {
  const king = findKing(color);
  return king ? isSquareAttacked(king.r, king.c, color === "alpha" ? "bravo" : "alpha", board) : true;
}

function isInCheckOn(color, snapshot) {
  let king = null;
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    if (snapshot[r][c]?.type === "k" && snapshot[r][c].color === color) king = { r, c };
  }
  return king ? isSquareAttacked(king.r, king.c, color === "alpha" ? "bravo" : "alpha", snapshot) : true;
}

function isSquareAttacked(r, c, byColor, snapshot) {
  for (let rr = 0; rr < 8; rr++) for (let cc = 0; cc < 8; cc++) {
    const piece = snapshot[rr][cc];
    if (!piece || piece.color !== byColor) continue;
    if (piece.type === "p") {
      const dir = piece.color === "alpha" ? -1 : 1;
      if (rr + dir === r && (cc - 1 === c || cc + 1 === c)) return true;
    }
    const rowDistance = Math.abs(rr - r);
    const colDistance = Math.abs(cc - c);
    if (piece.type === "k" && rowDistance + colDistance === 1) return true;
    if (piece.type === "n" && ((rowDistance === 2 && colDistance === 0) || (rowDistance === 0 && colDistance === 2))) return true;
    if (piece.type === "b" && rowDistance === 2 && colDistance === 2) return true;
    if (piece.type === "q" && rowDistance === colDistance && rowDistance >= 1 && rowDistance <= 3 && clearLine(rr, cc, r, c, snapshot)) return true;
    if (piece.type === "q" && ((rr === r && colDistance <= 3) || (cc === c && rowDistance <= 3)) && (rowDistance || colDistance) && clearLine(rr, cc, r, c, snapshot)) return true;
    if (piece.type === "r" && ((rr === r && colDistance === 2) || (cc === c && rowDistance === 2)) && clearLine(rr, cc, r, c, snapshot)) return true;
  }
  return false;
}

function clearLine(r1, c1, r2, c2, snapshot) {
  const dr = Math.sign(r2 - r1), dc = Math.sign(c2 - c1);
  let r = r1 + dr, c = c1 + dc;
  while (r !== r2 || c !== c2) {
    if (snapshot[r][c]) return false;
    r += dr; c += dc;
  }
  return true;
}

function checkGameEnd() {
  let hasMove = false;
  for (let r = 0; r < 8 && !hasMove; r++) for (let c = 0; c < 8 && !hasMove; c++) {
    if (board[r][c]?.color === turn && getLegalMoves(r, c).length) hasMove = true;
  }
  if (hasMove) return;
  gameOver = true;
  if (isInCheck(turn)) {
    modalTitle.textContent = `${turn === "alpha" ? "BRAVO" : "ALPHA"} WINS`;
  } else {
    modalTitle.textContent = "STALEMATE";
  }
  modal.hidden = false;
}

document.getElementById("newGame").addEventListener("click", resetGame);
document.getElementById("playAgain").addEventListener("click", resetGame);
resetGame();
