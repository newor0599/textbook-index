async function loadData() {
  const res = await fetch("../output.json");
  const data = await res.json();
  return data;
}

function update_detail(x) {
  let detail = document.querySelector("section#detail")
  let section = detail.children[1].children
  detail.children[0].src = x.cover
  section[0].innerText = x.title
  section[1].innerText = `Form ${x.grade}\n${x.type}\n${x.syllabus}\n${x.size}MB\n${x.cover}\n${x.pdf}`
}

const data = await loadData();
const books = data.books
let detail = document.querySelector("section#detail")
var scale = 100
detail.children[0].style.maxHeight = `60vh`
detail.children[0].style.maxWidth = `25vw`
books.forEach((x) => {
  var section = document.createElement("section")
  var img = document.createElement("img")
  var title = document.createElement("a")
  var info = document.createElement("a")

  img.src = x.cover
  img.width = 1 * scale
  img.height = 1.414 * scale
  img.onerror = () => {
    img.src = "nocover.jpg";
  };

  title.innerText = x.title
  info.innerText = `Form ${x.grade}\n${x.type}\n${x.syllabus}\n${x.size}MB`

  title.id = 'title'
  info.id = 'info'

  section.id = "book"
  section.appendChild(img)
  section.appendChild(title)
  section.appendChild(info)
  section.onclick = () => update_detail({ ...x, ...{ "cover": img.src } })
  document.querySelector("section#books").appendChild(section)
})

const fuse = new Fuse(books, {
  keys: ["title"],
  threshold: 0.3,
  ignoreLocation: true,
  useExtendedSearch: true,
  findAllMatches: true,
});
function searchBooks(query) {
  const results = fuse.search(query);
  return results.map(r => r.item);
}

document.querySelector("input#search").addEventListener("input", e => {
  var html_books = document.querySelectorAll("section#book")
  if (e.target.value.length === 0) {
    html_books.forEach((x) => {
      x.style.display = "flex";
    })
    return;
  }

  const results = searchBooks(e.target.value);
  const resultSet = new Set(results.map(r => r.title));
  html_books.forEach((el) => {
    el.style.display = resultSet.has(el.children[1].innerText) ? "flex" : "none";
  });
});
