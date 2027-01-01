#[derive(Debug, Clone)]
pub struct Program {
    pub interfaces: Vec<InterfaceDecl>,
    pub traits: Vec<TraitDecl>,
    pub enums: Vec<EnumDecl>,
    pub classes: Vec<ClassDecl>,
    pub functions: Vec<FuncDecl>,
    pub statements: Vec<Stmt>,
}

#[derive(Debug, Clone)]
pub struct EnumDecl {
    pub name: String,
    pub backing_type: Option<String>,
    pub cases: Vec<(String, Option<Expr>)>,
}

#[derive(Debug, Clone)]
pub struct InterfaceDecl {
    pub name: String,
    pub methods: Vec<FuncDecl>,
}

#[derive(Debug, Clone)]
pub struct TraitDecl {
    pub name: String,
    pub properties: Vec<PropDecl>,
    pub methods: Vec<FuncDecl>,
}

#[derive(Debug, Clone)]
pub struct ClassDecl {
    pub name: String,
    #[allow(dead_code)]
    pub module: String,
    pub parent: Option<String>,
    pub implements: Vec<String>,
    pub traits: Vec<String>,
    pub consts: Vec<(String, Expr)>,
    pub properties: Vec<PropDecl>,
    pub methods: Vec<FuncDecl>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Visibility {
    Public,
    Protected,
    Private,
}

#[derive(Debug, Clone)]
pub struct PropDecl {
    pub name: String,
    pub type_name: String,
    pub visibility: Visibility,
    pub is_static: bool,
    pub is_readonly: bool,
    pub default: Option<Expr>,
}

#[derive(Debug, Clone)]
pub struct Param {
    pub name: String,
    pub type_name: String,
    pub default: Option<Expr>,
}

#[derive(Debug, Clone)]
pub struct FuncDecl {
    pub name: String,
    pub module: String,
    pub is_static: bool,
    pub params: Vec<Param>,
    pub return_type: String,
    pub body: Vec<Stmt>,
}

#[derive(Debug, Clone)]
pub enum Stmt {
    VarAssign { name: String, op: String, value: Expr },
    PropAssign { target: Expr, prop: String, op: String, value: Expr },
    IndexAssign { target: Expr, index: Option<Expr>, value: Expr }, // index: None => $arr[] = $v
    Echo(Vec<Expr>),
    Return(Option<Expr>),
    Break,
    Continue,
    If {
        branches: Vec<(Expr, Vec<Stmt>)>,
        else_body: Vec<Stmt>,
    },
    Switch {
        expr: Expr,
        cases: Vec<(Option<Expr>, Vec<Stmt>)>,
    },
    TryCatch {
        try_body: Vec<Stmt>,
        catch_var: String,
        catch_body: Vec<Stmt>,
        finally_body: Vec<Stmt>,
    },
    Throw(Expr),
    While {
        cond: Expr,
        body: Vec<Stmt>,
    },
    For {
        init: Option<Box<Stmt>>,
        cond: Option<Expr>,
        step: Option<Box<Stmt>>,
        body: Vec<Stmt>,
    },
    Foreach {
        iterable: Expr,
        key_var: Option<String>,
        val_var: String,
        body: Vec<Stmt>,
    },
    ExprStmt(Expr),
}

#[derive(Debug, Clone)]
pub enum Expr {
    IntLit(i64),
    FloatLit(f64),
    StringLit(String),
    BoolLit(bool),
    NullLit,
    Var(String),
    Unary { op: String, operand: Box<Expr> },
    Binary { op: String, left: Box<Expr>, right: Box<Expr> },
    Ternary { cond: Box<Expr>, then_expr: Box<Expr>, else_expr: Box<Expr> },
    NullCoalesce { left: Box<Expr>, right: Box<Expr> },
    Call { name: String, args: Vec<Expr> },
    StaticCall { class_name: String, method: String, args: Vec<Expr> },
    StaticConst { class_name: String, name: String },
    MethodCall { target: Box<Expr>, method: String, args: Vec<Expr> },
    PropAccess { target: Box<Expr>, prop: String },
    NullSafeCall { target: Box<Expr>, method: String, args: Vec<Expr> },
    NullSafeProp { target: Box<Expr>, prop: String },
    NewObj { class_name: String, args: Vec<Expr> },
    ArrayLit { entries: Vec<(Option<Expr>, Expr)> },
    Index { target: Box<Expr>, index: Box<Expr> },
    ArrowFn { params: Vec<Param>, body: Box<Expr> },
    Closure { params: Vec<Param>, uses: Vec<String>, body: Vec<Stmt> },
    MatchExpr { subject: Box<Expr>, arms: Vec<(Vec<Expr>, Expr)>, default_arm: Option<Box<Expr>> },
    ClosureCall { callee: Box<Expr>, args: Vec<Expr> },
}
