package main

import (
	"encoding/json"
	"errors"
	"go/ast"
	"go/build"
	"go/constant"
	"go/importer"
	"go/parser"
	"go/token"
	"go/types"
	"maps"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"

	carddb "github.com/FourSoulsRepo/card_db"
	"github.com/FourSoulsRepo/four_souls/internal/enginedir"
)

const (
	enginePath   = "github.com/FourSoulsRepo/rules_engine"
	protocolPath = "github.com/FourSoulsRepo/server/protocol"
)

// contractFile lists the Go values the client writes by hand (FR-79);
// contract.test.ts finds each of them in the client.
var contractFile = filepath.Join("frontend", "src", "contract.json")

// contract is what contractFile holds.
type contract struct {
	// Enums are the engine's number and name types that a message
	// carries, with their constants.
	Enums map[string]map[string]any `json:"enums"`
	// Protocol are the exported constants of pkg/server/protocol.
	Protocol map[string]any `json:"protocol"`
	// Challenge are the engine's difficulties and present kinds.
	Challenge map[string]any `json:"challenge"`
	// Fields are the values of view fields that Go types as plain strings.
	Fields map[string][]string `json:"fields"`
	// Texts are the codes of Event.Text, by event kind.
	Texts map[string][]string `json:"texts"`
	// CardKinds is the kind each printed card type is sent with
	// (cardinfo.CardInfo.Kind), "" for none (FR-74).
	CardKinds map[string]string `json:"card_kinds"`
	// OpenTexts are the event kinds with a Text made while the game runs:
	// a seat, a counter's name, a card.
	OpenTexts []string `json:"open_texts"`
}

// TestContract writes the contract file with -update and fails while the
// file is stale. The values come from the Go source, the engine's from
// the folder Go builds with: the module cache or a linked clone.
func TestContract(t *testing.T) {
	data, err := json.MarshalIndent(readContract(t), "", "  ")
	if err != nil {
		t.Fatal(err)
	}
	data = append(data, '\n')
	if *updateKeys {
		if err = os.WriteFile(contractFile, data, 0o600); err != nil {
			t.Fatal(err)
		}
		return
	}
	old, err := os.ReadFile(contractFile) //nolint:gosec // a fixed file in the repo
	if err != nil && !errors.Is(err, os.ErrNotExist) {
		t.Fatal(err)
	}
	if string(old) != string(data) {
		t.Errorf("%s is stale: a value the client mirrors changed in Go; run mise exec -- go test . -run TestContract -update, then mise run frontend\n%s",
			contractFile, lineDiff(string(old), string(data)))
	}
}

// lineDiff names the lines only one of the two texts has.
func lineDiff(old, now string) string {
	was, is := strings.Split(old, "\n"), strings.Split(now, "\n")
	var out []string
	for _, l := range was {
		if !slices.Contains(is, l) {
			out = append(out, "- "+strings.TrimSpace(l))
		}
	}
	for _, l := range is {
		if !slices.Contains(was, l) {
			out = append(out, "+ "+strings.TrimSpace(l))
		}
	}
	return strings.Join(out, "\n")
}

func readContract(t *testing.T) contract {
	t.Helper()
	dir, err := enginedir.Dir(t.Context())
	if err != nil {
		t.Fatal(err)
	}
	root, err := filepath.Abs(".")
	if err != nil {
		t.Fatal(err)
	}
	fset := token.NewFileSet()
	from, ok := importer.ForCompiler(fset, "source", nil).(types.ImporterFrom)
	if !ok {
		t.Fatal("the source importer takes no folder")
	}
	protocol, err := from.ImportFrom(protocolPath, root, 0)
	if err != nil {
		t.Fatal(err)
	}
	src := readSource(t, fset, from, dir)

	c := contract{
		Enums:     map[string]map[string]any{},
		Protocol:  constants(protocol, func(o *types.Const) bool { return !fromPackage(o.Type(), "time") }),
		Challenge: constants(src.pkg, func(o *types.Const) bool { return hasPrefix(o.Name(), "Difficulty", "Present") }),
		Fields:    map[string][]string{},
		CardKinds: map[string]string{},
	}
	for _, typ := range carddb.Types() {
		kind, _ := carddb.KindOf(typ)
		c.CardKinds[typ] = kind.Pile()
	}
	for _, name := range messageEnums(protocol) {
		values := constants(src.pkg, func(o *types.Const) bool {
			n, isNamed := o.Type().(*types.Named)
			return isNamed && n.Obj().Name() == name
		})
		if len(values) > 0 {
			c.Enums[name] = values
		}
	}
	for _, f := range [][2]string{{"StatSourceView", "Stat"}, {"StatSourceView", "Lasts"}, {"RewardView", "Kind"}} {
		codes, open := src.field(f[0], f[1])
		if open || len(codes) == 0 {
			t.Errorf("can't read every value of the engine's %s.%s from its source (%q); teach goSource.values the new form", f[0], f[1], codes)
		}
		c.Fields[f[0]+"."+f[1]] = codes
	}
	c.Texts, c.OpenTexts = src.eventTexts()
	return c
}

func hasPrefix(s string, prefixes ...string) bool {
	return slices.ContainsFunc(prefixes, func(p string) bool { return strings.HasPrefix(s, p) })
}

// fromPackage: typ is a named type of the package at path.
func fromPackage(typ types.Type, path string) bool {
	n, ok := typ.(*types.Named)
	return ok && n.Obj().Pkg() != nil && n.Obj().Pkg().Path() == path
}

// constants are the exported constants of a package that want accepts.
func constants(pkg *types.Package, want func(*types.Const) bool) map[string]any {
	out := map[string]any{}
	for _, name := range pkg.Scope().Names() {
		o, ok := pkg.Scope().Lookup(name).(*types.Const)
		if ok && o.Exported() && want(o) {
			out[name] = constant.Val(o.Val())
		}
	}
	return out
}

// messageEnums are the engine's number and string types that a message
// of the protocol carries, by name.
func messageEnums(protocol *types.Package) []string {
	enums := map[string]bool{}
	seen := map[types.Type]bool{}
	var walk func(types.Type)
	walk = func(typ types.Type) {
		typ = types.Unalias(typ)
		if seen[typ] {
			return
		}
		seen[typ] = true
		if _, basic := typ.Underlying().(*types.Basic); basic && fromPackage(typ, enginePath) {
			if n, ok := typ.(*types.Named); ok {
				enums[n.Obj().Name()] = true
			}
		}
		switch u := typ.Underlying().(type) {
		case *types.Struct:
			for i := range u.NumFields() {
				if u.Field(i).Exported() && !strings.Contains(u.Tag(i), `json:"-"`) {
					walk(u.Field(i).Type())
				}
			}
		case *types.Pointer:
			walk(u.Elem())
		case *types.Slice:
			walk(u.Elem())
		case *types.Array:
			walk(u.Elem())
		case *types.Map:
			walk(u.Key())
			walk(u.Elem())
		}
	}
	for _, name := range protocol.Scope().Names() {
		if o, ok := protocol.Scope().Lookup(name).(*types.TypeName); ok && o.Exported() {
			walk(o.Type())
		}
	}
	return slices.Sorted(maps.Keys(enums))
}

// goSource is a package's source, to read which strings an expression
// may give.
type goSource struct {
	pkg   *types.Package
	info  *types.Info
	files []*ast.File
	// given are the expressions each variable or function is set to;
	// unknown are the variables set some other way (range, a, b := f()).
	given   map[types.Object][]ast.Expr
	unknown map[types.Object]bool
	funcs   map[types.Object]*function
	params  map[types.Object]param
	calls   map[types.Object][]*ast.CallExpr
}

type function struct {
	recv types.Object
	list []types.Object
	body *ast.BlockStmt
}

// param is the parameter at index of the function fn.
type param struct {
	fn    types.Object
	index int
}

// bound are the arguments of the call being read, by parameter.
type bound map[types.Object]arg

type arg struct {
	expr ast.Expr
	env  bound
}

func readSource(t *testing.T, fset *token.FileSet, from types.ImporterFrom, dir string) *goSource {
	t.Helper()
	pkg, err := build.ImportDir(dir, 0)
	if err != nil {
		t.Fatal(err)
	}
	s := &goSource{
		info:    &types.Info{Types: map[ast.Expr]types.TypeAndValue{}, Defs: map[*ast.Ident]types.Object{}, Uses: map[*ast.Ident]types.Object{}},
		given:   map[types.Object][]ast.Expr{},
		unknown: map[types.Object]bool{},
		funcs:   map[types.Object]*function{},
		params:  map[types.Object]param{},
		calls:   map[types.Object][]*ast.CallExpr{},
	}
	for _, name := range pkg.GoFiles {
		f, parseErr := parser.ParseFile(fset, filepath.Join(dir, name), nil, parser.SkipObjectResolution)
		if parseErr != nil {
			t.Fatal(parseErr)
		}
		s.files = append(s.files, f)
	}
	s.pkg, err = (&types.Config{Importer: from}).Check(enginePath, fset, s.files, s.info)
	if err != nil {
		t.Fatal(err)
	}
	s.each(s.index)
	return s
}

func (s *goSource) each(visit func(ast.Node)) {
	for _, f := range s.files {
		ast.Inspect(f, func(n ast.Node) bool {
			visit(n)
			return true
		})
	}
}

// object is the variable, constant or function an expression names.
func (s *goSource) object(e ast.Expr) types.Object {
	switch e := ast.Unparen(e).(type) {
	case *ast.Ident:
		return s.info.ObjectOf(e)
	case *ast.SelectorExpr:
		return s.info.ObjectOf(e.Sel)
	}
	return nil
}

// index notes what a node sets, declares or calls.
func (s *goSource) index(n ast.Node) {
	switch n := n.(type) {
	case *ast.AssignStmt:
		plain := n.Tok == token.ASSIGN || n.Tok == token.DEFINE
		for i, l := range n.Lhs {
			if plain && len(n.Lhs) == len(n.Rhs) {
				s.set(s.object(l), n.Rhs[i])
			} else {
				s.unknown[s.object(l)] = true
			}
		}
	case *ast.ValueSpec:
		for i, name := range n.Names {
			switch o := s.object(name); {
			case len(n.Values) == len(n.Names):
				s.set(o, n.Values[i])
			case len(n.Values) == 0:
				s.given[o] = []ast.Expr{} // starts empty; assignments follow
			default:
				s.unknown[o] = true
			}
		}
	case *ast.FuncDecl:
		s.function(s.object(n.Name), n.Recv, n.Type, n.Body)
	case *ast.CallExpr:
		if o := s.object(n.Fun); o != nil {
			s.calls[o] = append(s.calls[o], n)
		}
	}
}

func (s *goSource) set(o types.Object, e ast.Expr) {
	if o == nil {
		return
	}
	s.given[o] = append(s.given[o], e)
	if f, ok := e.(*ast.FuncLit); ok {
		s.function(o, nil, f.Type, f.Body)
	}
}

func (s *goSource) function(o types.Object, recv *ast.FieldList, typ *ast.FuncType, body *ast.BlockStmt) {
	f := &function{body: body}
	if recv != nil && len(recv.List[0].Names) > 0 {
		f.recv = s.object(recv.List[0].Names[0])
	}
	for _, field := range typ.Params.List {
		for _, name := range field.Names {
			p := s.object(name)
			s.params[p] = param{fn: o, index: len(f.list)}
			f.list = append(f.list, p)
		}
	}
	s.funcs[o] = f
}

// values are the strings e may give; open: it may give others too, known
// only while the game runs. It follows constants, "+", variables,
// tables, functions, and parameters to every call.
func (s *goSource) values(e ast.Expr, env bound) (out []string, open bool) {
	return s.read(e, env, 0)
}

// maxDepth stops at a value that depends on itself.
const maxDepth = 20

func (s *goSource) read(e ast.Expr, env bound, depth int) (out []string, open bool) {
	e = ast.Unparen(e)
	if v := s.info.Types[e].Value; v != nil && v.Kind() == constant.String {
		return []string{constant.StringVal(v)}, false
	}
	if depth > maxDepth {
		return nil, true
	}
	depth++
	all := func(list []ast.Expr, in bound) (got []string, more bool) {
		for _, x := range list {
			v, o := s.read(x, in, depth)
			got, more = append(got, v...), more || o
		}
		return got, more
	}
	switch e := e.(type) {
	case *ast.Ident:
		o := s.object(e)
		if a, ok := env[o]; ok {
			return s.read(a.expr, a.env, depth)
		}
		out, open = all(s.given[o], env)
		p, isParam := s.params[o]
		if !isParam {
			return out, open || s.unknown[o] || s.given[o] == nil
		}
		for _, call := range s.calls[p.fn] {
			if p.index >= len(call.Args) {
				return out, true
			}
			v, more := s.read(call.Args[p.index], nil, depth)
			out, open = append(out, v...), open || more
		}
		// The cards call an exported function too.
		return out, open || p.fn.Exported()
	case *ast.BinaryExpr:
		left, a := s.read(e.X, env, depth)
		right, b := s.read(e.Y, env, depth)
		for _, l := range left {
			for _, r := range right {
				out = append(out, l+r)
			}
		}
		return out, a || b
	case *ast.IndexExpr:
		return all(s.entries(e, env))
	case *ast.CallExpr:
		return s.call(e, env, depth)
	}
	return nil, true
}

// entries are the values e, table[key], may be: the one of a constant
// key, else every one. The table is a variable set once.
func (s *goSource) entries(e *ast.IndexExpr, env bound) (list []ast.Expr, in bound) {
	given := s.given[s.object(e.X)]
	if len(given) != 1 {
		return []ast.Expr{e.X}, nil // no strings to read: open
	}
	table, ok := given[0].(*ast.CompositeLit)
	if !ok {
		return []ast.Expr{e.X}, nil
	}
	key := s.constant(e.Index, env)
	for i, x := range table.Elts {
		at := constant.MakeInt64(int64(i))
		if kv, isKV := x.(*ast.KeyValueExpr); isKV {
			x, at = kv.Value, s.info.Types[kv.Key].Value
		}
		if key != nil && at != nil && key.Kind() == at.Kind() && constant.Compare(key, token.EQL, at) {
			return []ast.Expr{x}, nil
		}
		list = append(list, x)
	}
	return list, nil
}

// constant is the constant e is, here or as the argument of the call
// being read; nil for none.
func (s *goSource) constant(e ast.Expr, env bound) constant.Value {
	for {
		if v := s.info.Types[e].Value; v != nil {
			return v
		}
		a, ok := env[s.object(e)]
		if !ok {
			return nil
		}
		e, env = a.expr, a.env
	}
}

// call are the values of every return of a function.
func (s *goSource) call(e *ast.CallExpr, env bound, depth int) (out []string, open bool) {
	f := s.funcs[s.object(e.Fun)]
	if f == nil || f.body == nil || len(f.list) != len(e.Args) {
		return nil, true
	}
	in := bound{}
	for i, p := range f.list {
		in[p] = arg{expr: e.Args[i], env: env}
	}
	if sel, isMethod := e.Fun.(*ast.SelectorExpr); isMethod && f.recv != nil {
		in[f.recv] = arg{expr: sel.X, env: env}
	}
	ast.Inspect(f.body, func(n ast.Node) bool {
		if ret, ok := n.(*ast.ReturnStmt); ok {
			if len(ret.Results) != 1 {
				open = true
				return false
			}
			v, more := s.read(ret.Results[0], in, depth)
			out, open = append(out, v...), open || more
		}
		_, inner := n.(*ast.FuncLit)
		return !inner // its returns are not this function's
	})
	return out, open
}

// literals calls visit with the fields of each T{Field: …} of the
// package's type named name.
func (s *goSource) literals(name string, visit func(lit *ast.CompositeLit, fields map[string]ast.Expr)) {
	s.each(func(n ast.Node) {
		lit, ok := n.(*ast.CompositeLit)
		if !ok || !s.isType(lit, name) {
			return
		}
		fields := map[string]ast.Expr{}
		for _, x := range lit.Elts {
			if kv, isKV := x.(*ast.KeyValueExpr); isKV {
				if key, isIdent := kv.Key.(*ast.Ident); isIdent {
					fields[key.Name] = kv.Value
				}
			}
		}
		visit(lit, fields)
	})
}

// isType: e is a value of, or a pointer to, the package's type name.
func (s *goSource) isType(e ast.Expr, name string) bool {
	typ := s.info.TypeOf(e)
	if p, ok := typ.(*types.Pointer); ok {
		typ = p.Elem()
	}
	n, ok := typ.(*types.Named)
	return ok && n.Obj().Pkg() == s.pkg && n.Obj().Name() == name
}

// assigned calls visit for each x.field = value, x of the type name.
func (s *goSource) assigned(name, field string, visit func(x, value ast.Expr)) {
	s.each(func(n ast.Node) {
		a, ok := n.(*ast.AssignStmt)
		if !ok || len(a.Lhs) != len(a.Rhs) {
			return
		}
		for i, l := range a.Lhs {
			if sel, isSel := l.(*ast.SelectorExpr); isSel && sel.Sel.Name == field && s.isType(sel.X, name) {
				visit(sel.X, a.Rhs[i])
			}
		}
	})
}

// field are the values the engine gives a field of a view struct.
func (s *goSource) field(name, field string) (codes []string, open bool) {
	add := func(e ast.Expr) {
		v, more := s.values(e, nil)
		codes, open = append(codes, v...), open || more
	}
	s.literals(name, func(_ *ast.CompositeLit, fields map[string]ast.Expr) {
		if e := fields[field]; e != nil {
			add(e)
		}
	})
	s.assigned(name, field, func(_, value ast.Expr) { add(value) })
	return tidy(codes), open
}

// eventTexts are the codes the engine writes into Event.Text, by event
// kind, and the kinds whose text may also be made while the game runs.
func (s *goSource) eventTexts() (texts map[string][]string, open []string) {
	texts = map[string][]string{}
	add := func(kind, text ast.Expr) {
		kinds, _ := s.values(kind, nil)
		codes, more := s.values(text, nil)
		for _, k := range tidy(kinds) {
			texts[k] = append(texts[k], codes...)
			if more {
				open = append(open, k)
			}
		}
	}
	kindOf := map[ast.Expr]ast.Expr{}
	s.literals("Event", func(lit *ast.CompositeLit, fields map[string]ast.Expr) {
		kindOf[lit] = fields["Kind"]
		if fields["Text"] != nil {
			add(fields["Kind"], fields["Text"])
		}
	})
	s.assigned("Event", "Text", func(x, value ast.Expr) {
		for _, e := range s.given[s.object(x)] {
			if kindOf[e] != nil {
				add(kindOf[e], value)
			}
		}
	})
	for k, codes := range texts {
		texts[k] = tidy(codes)
		if len(texts[k]) == 0 {
			delete(texts, k) // open alone
		}
	}
	return texts, tidy(open)
}

// tidy sorts the codes, each once, without the empty one.
func tidy(codes []string) []string {
	slices.Sort(codes)
	return slices.DeleteFunc(slices.Compact(codes), func(c string) bool { return c == "" })
}
