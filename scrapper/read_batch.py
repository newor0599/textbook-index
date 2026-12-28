import json
import datetime

# Read book data
with open("books_data.json", "r") as f:
    data = f.readlines()
data = json.loads("".join(data))

# Diving into data
table = data["dataResponse"][0]["dataSubset"][0]["dataset"]["tableDataset"]
columns = table["column"]
links = [i for i in columns[0]["stringColumn"]["values"]]

# Data extraction
total_book = table["size"]

book_grade = [int(i.split(" ")[-1]) for i in columns[1]["stringColumn"]["values"]]
book_title = [i for i in columns[2]["stringColumn"]["values"]]
book_type = [i for i in columns[3]["stringColumn"]["values"]]
book_syllabus = [i for i in columns[4]["stringColumn"]["values"]]
book_size = [float(i.split(" MB")[0]) for i in columns[5]["stringColumn"]["values"]]
book_pdf = [i.split(" MB")[1].strip() for i in columns[5]["stringColumn"]["values"]]
book_cover = ["https://" + i.split("https://")[1].strip() for i in links]

book_grade_null = columns[1]["nullIndex"]
book_title_null = columns[2]["nullIndex"]
book_type_null = columns[3]["nullIndex"]
book_syllabus_null = columns[4]["nullIndex"]
book_size_null = columns[5]["nullIndex"]
book_pdf_null = columns[5]["nullIndex"]
book_cover_null = columns[0]["nullIndex"]

# Aligning null index
for i in book_cover_null:
    book_cover.insert(i, None)
for i in book_size_null:
    book_size.insert(i, 0)
for i in book_pdf_null:
    book_pdf.insert(i, None)

# Filter false book cover
for i, x in enumerate(book_cover):
    if x is None:
        continue
    print(x)
    if x.find("drive.google.com") >= 0:
        book_cover[i] = None

# Jsonify
books = []
for i in range(total_book):
    books.append(
        {
            "title": book_title[i],
            "grade": book_grade[i],
            "type": book_type[i],
            "syllabus": book_syllabus[i],
            "size": book_size[i],
            "cover": book_cover[i],
            "pdf": book_pdf[i],
        }
    )
json_data = {
    "metadata": {
        "total_book": total_book,
        "total_book_size": sum(book_size),
        "last_update": datetime.datetime.now().timestamp(),
    },
    "books": books,
}

# Write output
with open("output.json", "w") as f:
    f.write(json.dumps(json_data, indent=True))
# Display data
print("Data length")
print(f"- {'Grade length':<20}", len(book_grade))
print(f"- {'Title length':<20}", len(book_title))
print(f"- {'Type length':<20}", len(book_type))
print(f"- {'Syllabus length':<20}", len(book_syllabus))
print(f"- {'Size length':<20}", len(book_size))
print(f"- {'PDF length':<20}", len(book_pdf))
print(f"- {'Cover length':<20}", len(book_cover))

print()
print("Null indexes")
print(f"- {'Grade null index':<20}", book_grade_null)
print(f"- {'Title null index':<20}", book_title_null)
print(f"- {'Type null index':<20}", book_type_null)
print(f"- {'Syllabus null index':<20}", book_syllabus_null)
print(f"- {'Size null index':<20}", book_size_null)
print(f"- {'PDF null index':<20}", book_pdf_null)
print(f"- {'Cover null index':<20}", book_cover_null)

print()
print("Summary")
print(f"- {'Total books':<20}", total_book)
print(f"- {'Total book size':<20}", round(sum(book_size) / 1024, 2), "GB")
