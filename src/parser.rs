use std::fmt;

use crate::ast::*;
use crate::lexer::{Token, TokenKind};

#[derive(Debug)]
pub struct ParseError {
    pub message: String,
    pub line: usize,
    pub col: usize,
}

impl fmt::Display for ParseError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "Parse error at {}:{}: {}", self.line, self.col, self.message)
    }
}

pub struct Parser {
    tokens: Vec<Token>,
    pos: usize,
    line_modules: Vec<String>,
}

impl Parser {
    pub fn new(tokens: Vec<Token>) -> Self {
        Self { tokens, pos: 0, line_modules: Vec::new() }
    }

    pub fn with_line_modules(tokens: Vec<Token>, line_modules: Vec<String>) -> Self {
        Self { tokens, pos: 0, line_modules }
    }

    fn current_module(&self, line: usize) -> String {
        if line >= 2 {
            if let Some(m) = self.line_modules.get(line - 2) {
                if !m.is_empty() {
                    return m.clone();
                }
            }
        }
        "main".into()
    }

    fn peek(&self) -> &Token {
        self.tokens.get(self.pos).unwrap_or_else(|| self.tokens.last().unwrap())
    }

    fn peek_at(&self, offset: usize) -> &Token {
        self.tokens
            .get(self.pos + offset)
            .unwrap_or_else(|| self.tokens.last().unwrap())
    }

    fn advance(&mut self) -> Token {
        let tok = self.peek().clone();
        if self.pos < self.tokens.len() {
            self.pos += 1;
        }
        tok
    }

    fn err(&self, msg: impl Into<String>) -> ParseError {
        let t = self.peek();
        ParseError {
            message: msg.into(),
            line: t.line,
            col: t.col,
        }
    }

    fn expect(&mut self, expected: &TokenKind) -> Result<Token, ParseError> {
        if &self.peek().kind == expected {
            Ok(self.advance())
        } else {
            Err(self.err(format!("Expected {:?}, got {:?}", expected, self.peek().kind)))
        }
    }

    fn match_kind(&mut self, expected: &TokenKind) -> bool {
        if &self.peek().kind == expected {
            self.advance();
            true
        } else {
            false
        }
    }

    fn is_type_token(kind: &TokenKind) -> bool {
        matches!(
            kind,
            TokenKind::TypeInt
                | TokenKind::TypeFloat
                | TokenKind::TypeString
                | TokenKind::TypeBool
                | TokenKind::TypeVoid
                | TokenKind::TypeArray
                | TokenKind::TypeMixed
                | TokenKind::Ident(_)
        )
    }

    fn parse_type(&mut self) -> Result<String, ParseError> {
        let tok = self.advance();
        match tok.kind {
            TokenKind::TypeInt => Ok("int".into()),
            TokenKind::TypeFloat => Ok("float".into()),
            TokenKind::TypeString => Ok("string".into()),
            TokenKind::TypeBool => Ok("bool".into()),
            TokenKind::TypeVoid => Ok("void".into()),
            TokenKind::TypeArray => Ok("array".into()),
            TokenKind::TypeMixed => Ok("mixed".into()),
            TokenKind::Ident(name) => Ok(name),
            other => Err(ParseError {
                message: format!("Expected type name, got {:?}", other),
                line: tok.line,
                col: tok.col,
            }),
        }
    }

    fn expect_ident(&mut self) -> Result<String, ParseError> {
        let tok = self.advance();
        match tok.kind {
            TokenKind::Ident(s) => Ok(s),
            other => Err(ParseError {
                message: format!("Expected identifier, got {:?}", other),
                line: tok.line,
                col: tok.col,
            }),
        }
    }

    fn expect_var(&mut self) -> Result<String, ParseError> {
        let tok = self.advance();
        match tok.kind {
            TokenKind::Var(s) => Ok(s),
            other => Err(ParseError {
                message: format!("Expected variable, got {:?}", other),
                line: tok.line,
                col: tok.col,
            }),
        }
    }

    pub fn parse(&mut self) -> Result<Program, ParseError> {
        let mut interfaces = Vec::new();
        let mut traits = Vec::new();
        let mut classes = Vec::new();
        let mut functions = Vec::new();
        let mut statements = Vec::new();

        while self.peek().kind != TokenKind::Eof {
            match self.peek().kind {
                TokenKind::Interface => interfaces.push(self.parse_interface()?),
                TokenKind::Trait => traits.push(self.parse_trait()?),
                TokenKind::Class => classes.push(self.parse_class()?),
                TokenKind::Function => functions.push(self.parse_function()?),
                _ => statements.push(self.parse_stmt()?),
            }
        }

        Ok(Program { interfaces, traits, classes, functions, statements })
    }

    fn parse_interface(&mut self) -> Result<InterfaceDecl, ParseError> {
        self.expect(&TokenKind::Interface)?;
        let name = self.expect_ident()?;
        self.expect(&TokenKind::LBrace)?;
        let mut methods = Vec::new();
        while !matches!(self.peek().kind, TokenKind::RBrace | TokenKind::Eof) {
            while matches!(self.peek().kind, TokenKind::Public | TokenKind::Private | TokenKind::Protected) {
                self.advance();
            }
            self.expect(&TokenKind::Function)?;
            let mname = self.expect_ident()?;
            self.expect(&TokenKind::LParen)?;
            let params = self.parse_param_list()?;
            self.expect(&TokenKind::RParen)?;
            let return_type = if self.match_kind(&TokenKind::Colon) {
                self.parse_type()?
            } else {
                "void".into()
            };
            self.expect(&TokenKind::Semi)?;
            methods.push(FuncDecl { name: mname, module: "iface".into(), is_static: false, params, return_type, body: Vec::new() });
        }
        self.expect(&TokenKind::RBrace)?;
        Ok(InterfaceDecl { name, methods })
    }

    fn parse_trait(&mut self) -> Result<TraitDecl, ParseError> {
        self.expect(&TokenKind::Trait)?;
        let name = self.expect_ident()?;
        self.expect(&TokenKind::LBrace)?;
        let mut properties = Vec::new();
        let mut methods = Vec::new();
        while !matches!(self.peek().kind, TokenKind::RBrace | TokenKind::Eof) {
            let mut is_static = false;
            loop {
                match self.peek().kind {
                    TokenKind::Public | TokenKind::Private | TokenKind::Protected => { self.advance(); }
                    TokenKind::Static => { is_static = true; self.advance(); }
                    _ => break,
                }
            }
            if self.peek().kind == TokenKind::Function {
                let mut m = self.parse_function()?;
                m.is_static = is_static;
                methods.push(m);
            } else {
                let type_name = if Self::is_type_token(&self.peek().kind)
                    && matches!(self.peek_at(1).kind, TokenKind::Var(_))
                {
                    self.parse_type()?
                } else {
                    "string".into()
                };
                let prop_name = self.expect_var()?;
                let default = if self.match_kind(&TokenKind::Assign) {
                    Some(self.parse_expr()?)
                } else {
                    None
                };
                self.expect(&TokenKind::Semi)?;
                properties.push(PropDecl { name: prop_name, type_name, is_static, default });
            }
        }
        self.expect(&TokenKind::RBrace)?;
        Ok(TraitDecl { name, properties, methods })
    }

    fn parse_param_list(&mut self) -> Result<Vec<Param>, ParseError> {
        let mut params = Vec::new();
        if self.peek().kind != TokenKind::RParen {
            loop {
                let type_name = if Self::is_type_token(&self.peek().kind)
                    && matches!(self.peek_at(1).kind, TokenKind::Var(_))
                {
                    self.parse_type()?
                } else {
                    "auto".into()
                };
                let pname = self.expect_var()?;
                let default = if self.match_kind(&TokenKind::Assign) {
                    Some(self.parse_expr()?)
                } else {
                    None
                };
                params.push(Param { name: pname, type_name, default });
                if !self.match_kind(&TokenKind::Comma) {
                    break;
                }
            }
        }
        Ok(params)
    }

    fn parse_class(&mut self) -> Result<ClassDecl, ParseError> {
        let start_tok = self.expect(&TokenKind::Class)?;
        let module = self.current_module(start_tok.line);
        let name = self.expect_ident()?;
        let parent = if self.match_kind(&TokenKind::Extends) {
            Some(self.expect_ident()?)
        } else {
            None
        };
        let mut implements = Vec::new();
        if self.match_kind(&TokenKind::Implements) {
            loop {
                implements.push(self.expect_ident()?);
                if !self.match_kind(&TokenKind::Comma) {
                    break;
                }
            }
        }
        self.expect(&TokenKind::LBrace)?;

        let mut traits = Vec::new();
        let mut consts = Vec::new();
        let mut properties = Vec::new();
        let mut methods = Vec::new();

        while !matches!(self.peek().kind, TokenKind::RBrace | TokenKind::Eof) {
            if self.match_kind(&TokenKind::Use) {
                loop {
                    traits.push(self.expect_ident()?);
                    if !self.match_kind(&TokenKind::Comma) {
                        break;
                    }
                }
                self.expect(&TokenKind::Semi)?;
                continue;
            }
            let mut is_static = false;
            loop {
                match self.peek().kind {
                    TokenKind::Public | TokenKind::Private | TokenKind::Protected => {
                        self.advance();
                    }
                    TokenKind::Static => {
                        is_static = true;
                        self.advance();
                    }
                    _ => break,
                }
            }

            if self.match_kind(&TokenKind::Const) {
                let cname = self.expect_ident()?;
                self.expect(&TokenKind::Assign)?;
                let val = self.parse_expr()?;
                self.expect(&TokenKind::Semi)?;
                consts.push((cname, val));
            } else if self.peek().kind == TokenKind::Function {
                let mut m = self.parse_function()?;
                m.is_static = is_static;
                methods.push(m);
            } else {
                let type_name = if Self::is_type_token(&self.peek().kind)
                    && matches!(self.peek_at(1).kind, TokenKind::Var(_))
                {
                    self.parse_type()?
                } else {
                    "string".into()
                };
                let prop_name = self.expect_var()?;
                let default = if self.match_kind(&TokenKind::Assign) {
                    Some(self.parse_expr()?)
                } else {
                    None
                };
                self.expect(&TokenKind::Semi)?;
                properties.push(PropDecl {
                    name: prop_name,
                    type_name,
                    is_static,
                    default,
                });
            }
        }

        self.expect(&TokenKind::RBrace)?;
        Ok(ClassDecl { name, module, parent, implements, traits, consts, properties, methods })
    }

    fn parse_function(&mut self) -> Result<FuncDecl, ParseError> {
        let start_tok = self.expect(&TokenKind::Function)?;
        let module = self.current_module(start_tok.line);
        let name = self.expect_ident()?;
        self.expect(&TokenKind::LParen)?;

        let mut params = Vec::new();
        if self.peek().kind != TokenKind::RParen {
            loop {
                let type_name = if Self::is_type_token(&self.peek().kind)
                    && matches!(self.peek_at(1).kind, TokenKind::Var(_))
                {
                    self.parse_type()?
                } else {
                    "auto".into()
                };
                let pname = self.expect_var()?;
                let default = if self.match_kind(&TokenKind::Assign) {
                    Some(self.parse_expr()?)
                } else {
                    None
                };
                params.push(Param { name: pname, type_name, default });
                if !self.match_kind(&TokenKind::Comma) {
                    break;
                }
            }
        }
        self.expect(&TokenKind::RParen)?;

        let return_type = if self.match_kind(&TokenKind::Colon) {
            self.parse_type()?
        } else {
            "void".into()
        };

        let body = self.parse_block()?;
        Ok(FuncDecl { name, module, is_static: false, params, return_type, body })
    }

    fn parse_block(&mut self) -> Result<Vec<Stmt>, ParseError> {
        self.expect(&TokenKind::LBrace)?;
        let mut stmts = Vec::new();
        while !matches!(self.peek().kind, TokenKind::RBrace | TokenKind::Eof) {
            stmts.push(self.parse_stmt()?);
        }
        self.expect(&TokenKind::RBrace)?;
        Ok(stmts)
    }

    fn parse_stmt(&mut self) -> Result<Stmt, ParseError> {
        match self.peek().kind {
            TokenKind::Echo => self.parse_echo(),
            TokenKind::Return => self.parse_return(),
            TokenKind::Break => {
                self.advance();
                self.expect(&TokenKind::Semi)?;
                Ok(Stmt::Break)
            }
            TokenKind::Continue => {
                self.advance();
                self.expect(&TokenKind::Semi)?;
                Ok(Stmt::Continue)
            }
            TokenKind::If => self.parse_if(),
            TokenKind::Switch => self.parse_switch(),
            TokenKind::Try => self.parse_try_catch(),
            TokenKind::Throw => self.parse_throw(),
            TokenKind::While => self.parse_while(),
            TokenKind::For => self.parse_for(),
            TokenKind::Foreach => self.parse_foreach(),
            _ => {
                let s = self.parse_simple_stmt()?;
                self.expect(&TokenKind::Semi)?;
                Ok(s)
            }
        }
    }

    fn is_assign_op(kind: &TokenKind) -> bool {
        matches!(
            kind,
            TokenKind::Assign
                | TokenKind::PlusAssign
                | TokenKind::MinusAssign
                | TokenKind::StarAssign
                | TokenKind::SlashAssign
                | TokenKind::PercentAssign
                | TokenKind::BitAndAssign
                | TokenKind::BitOrAssign
                | TokenKind::BitXorAssign
                | TokenKind::ShlAssign
                | TokenKind::ShrAssign
                | TokenKind::DotAssign
        )
    }

    fn parse_simple_stmt(&mut self) -> Result<Stmt, ParseError> {
        // Check for $var++ / $var--
        if let TokenKind::Var(name) = self.peek().kind.clone() {
            match self.peek_at(1).kind {
                TokenKind::PlusPlus => {
                    self.advance();
                    self.advance();
                    return Ok(Stmt::VarAssign {
                        name,
                        op: "+=".into(),
                        value: Expr::IntLit(1),
                    });
                }
                TokenKind::MinusMinus => {
                    self.advance();
                    self.advance();
                    return Ok(Stmt::VarAssign {
                        name,
                        op: "-=".into(),
                        value: Expr::IntLit(1),
                    });
                }
                _ => {}
            }
        }

        // Parse LHS expression (handles $x, $this->prop, $arr[$i], $arr[])
        if let TokenKind::Var(name) = self.peek().kind.clone() {
            if Self::is_assign_op(&self.peek_at(1).kind) {
                self.advance();
                let op = self.parse_assign_op()?;
                let value = self.parse_expr()?;
                return Ok(Stmt::VarAssign { name, op, value });
            }
            // $arr[] = $val
            if self.peek_at(1).kind == TokenKind::LBracket && self.peek_at(2).kind == TokenKind::RBracket {
                self.advance();
                self.advance();
                self.advance();
                self.expect(&TokenKind::Assign)?;
                let value = self.parse_expr()?;
                return Ok(Stmt::IndexAssign {
                    target: Expr::Var(name),
                    index: None,
                    value,
                });
            }
        }

        let expr = self.parse_expr()?;

        // Push to any array expression: $this->posts[] = $v, $arr[] = $v
        if self.peek().kind == TokenKind::LBracket && self.peek_at(1).kind == TokenKind::RBracket {
            self.advance();
            self.advance();
            self.expect(&TokenKind::Assign)?;
            let value = self.parse_expr()?;
            return Ok(Stmt::IndexAssign {
                target: expr,
                index: None,
                value,
            });
        }

        // Assignment to property or index: $this->x = $v, $arr[$k] = $v
        if Self::is_assign_op(&self.peek().kind) {
            let op = self.parse_assign_op()?;
            let value = self.parse_expr()?;
            match expr {
                Expr::PropAccess { target, prop } => {
                    return Ok(Stmt::PropAssign {
                        target: *target,
                        prop,
                        op,
                        value,
                    });
                }
                Expr::Index { target, index } => {
                    return Ok(Stmt::IndexAssign {
                        target: *target,
                        index: Some(*index),
                        value,
                    });
                }
                _ => return Err(self.err("Invalid assignment target")),
            }
        }

        Ok(Stmt::ExprStmt(expr))
    }

    fn parse_assign_op(&mut self) -> Result<String, ParseError> {
        let tok = self.advance();
        match tok.kind {
            TokenKind::Assign => Ok("=".into()),
            TokenKind::PlusAssign => Ok("+=".into()),
            TokenKind::MinusAssign => Ok("-=".into()),
            TokenKind::StarAssign => Ok("*=".into()),
            TokenKind::SlashAssign => Ok("/=".into()),
            TokenKind::PercentAssign => Ok("%=".into()),
            TokenKind::BitAndAssign => Ok("&=".into()),
            TokenKind::BitOrAssign => Ok("|=".into()),
            TokenKind::BitXorAssign => Ok("^=".into()),
            TokenKind::ShlAssign => Ok("<<=".into()),
            TokenKind::ShrAssign => Ok(">>=".into()),
            TokenKind::DotAssign => Ok(".=".into()),
            other => Err(ParseError {
                message: format!("Expected assignment operator, got {:?}", other),
                line: tok.line,
                col: tok.col,
            }),
        }
    }

    fn parse_echo(&mut self) -> Result<Stmt, ParseError> {
        self.expect(&TokenKind::Echo)?;
        let mut vals = vec![self.parse_expr()?];
        while self.match_kind(&TokenKind::Comma) {
            vals.push(self.parse_expr()?);
        }
        self.expect(&TokenKind::Semi)?;
        Ok(Stmt::Echo(vals))
    }

    fn parse_return(&mut self) -> Result<Stmt, ParseError> {
        self.expect(&TokenKind::Return)?;
        if self.match_kind(&TokenKind::Semi) {
            return Ok(Stmt::Return(None));
        }
        let val = self.parse_expr()?;
        self.expect(&TokenKind::Semi)?;
        Ok(Stmt::Return(Some(val)))
    }

    fn parse_if(&mut self) -> Result<Stmt, ParseError> {
        self.expect(&TokenKind::If)?;
        self.expect(&TokenKind::LParen)?;
        let cond = self.parse_expr()?;
        self.expect(&TokenKind::RParen)?;
        let mut branches = vec![(cond, self.parse_block()?)];

        while self.match_kind(&TokenKind::ElseIf) {
            self.expect(&TokenKind::LParen)?;
            let c = self.parse_expr()?;
            self.expect(&TokenKind::RParen)?;
            branches.push((c, self.parse_block()?));
        }

        let else_body = if self.match_kind(&TokenKind::Else) {
            self.parse_block()?
        } else {
            Vec::new()
        };

        Ok(Stmt::If { branches, else_body })
    }

    fn parse_while(&mut self) -> Result<Stmt, ParseError> {
        self.expect(&TokenKind::While)?;
        self.expect(&TokenKind::LParen)?;
        let cond = self.parse_expr()?;
        self.expect(&TokenKind::RParen)?;
        let body = self.parse_block()?;
        Ok(Stmt::While { cond, body })
    }

    fn parse_for(&mut self) -> Result<Stmt, ParseError> {
        self.expect(&TokenKind::For)?;
        self.expect(&TokenKind::LParen)?;
        let init = if self.peek().kind == TokenKind::Semi {
            None
        } else {
            Some(Box::new(self.parse_simple_stmt()?))
        };
        self.expect(&TokenKind::Semi)?;
        let cond = if self.peek().kind == TokenKind::Semi {
            None
        } else {
            Some(self.parse_expr()?)
        };
        self.expect(&TokenKind::Semi)?;
        let step = if self.peek().kind == TokenKind::RParen {
            None
        } else {
            Some(Box::new(self.parse_simple_stmt()?))
        };
        self.expect(&TokenKind::RParen)?;
        let body = self.parse_block()?;
        Ok(Stmt::For { init, cond, step, body })
    }

    fn parse_foreach(&mut self) -> Result<Stmt, ParseError> {
        self.expect(&TokenKind::Foreach)?;
        self.expect(&TokenKind::LParen)?;
        let iterable = self.parse_expr()?;
        self.expect(&TokenKind::As)?;
        let first_var = self.expect_var()?;
        let (key_var, val_var) = if self.match_kind(&TokenKind::FatArrow) {
            (Some(first_var), self.expect_var()?)
        } else {
            (None, first_var)
        };
        self.expect(&TokenKind::RParen)?;
        let body = self.parse_block()?;
        Ok(Stmt::Foreach { iterable, key_var, val_var, body })
    }

    fn parse_switch(&mut self) -> Result<Stmt, ParseError> {
        self.expect(&TokenKind::Switch)?;
        self.expect(&TokenKind::LParen)?;
        let expr = self.parse_expr()?;
        self.expect(&TokenKind::RParen)?;
        self.expect(&TokenKind::LBrace)?;
        let mut cases = Vec::new();
        while !matches!(self.peek().kind, TokenKind::RBrace | TokenKind::Eof) {
            let pat = if self.match_kind(&TokenKind::Case) {
                let e = self.parse_expr()?;
                self.expect(&TokenKind::Colon)?;
                Some(e)
            } else if self.match_kind(&TokenKind::Default) {
                self.expect(&TokenKind::Colon)?;
                None
            } else {
                return Err(self.err("Expected 'case' or 'default' in switch"));
            };
            let mut body = Vec::new();
            while !matches!(
                self.peek().kind,
                TokenKind::Case | TokenKind::Default | TokenKind::RBrace | TokenKind::Eof
            ) {
                if self.peek().kind == TokenKind::Break {
                    self.advance();
                    self.expect(&TokenKind::Semi)?;
                    break;
                }
                body.push(self.parse_stmt()?);
            }
            cases.push((pat, body));
        }
        self.expect(&TokenKind::RBrace)?;
        Ok(Stmt::Switch { expr, cases })
    }

    fn parse_try_catch(&mut self) -> Result<Stmt, ParseError> {
        self.expect(&TokenKind::Try)?;
        let try_body = self.parse_block()?;
        self.expect(&TokenKind::Catch)?;
        self.expect(&TokenKind::LParen)?;
        // Optional exception type name (e.g. Exception $e or Throwable $e)
        if Self::is_type_token(&self.peek().kind) && matches!(self.peek_at(1).kind, TokenKind::Var(_)) {
            self.advance();
        }
        let catch_var = self.expect_var()?;
        self.expect(&TokenKind::RParen)?;
        let catch_body = self.parse_block()?;
        Ok(Stmt::TryCatch { try_body, catch_var, catch_body })
    }

    fn parse_throw(&mut self) -> Result<Stmt, ParseError> {
        self.expect(&TokenKind::Throw)?;
        let expr = self.parse_expr()?;
        self.expect(&TokenKind::Semi)?;
        Ok(Stmt::Throw(expr))
    }

    // --- Expressions ---

    fn parse_expr(&mut self) -> Result<Expr, ParseError> {
        self.parse_ternary()
    }

    fn parse_ternary(&mut self) -> Result<Expr, ParseError> {
        let cond = self.parse_null_coalesce()?;
        if self.match_kind(&TokenKind::Question) {
            let then_expr = self.parse_expr()?;
            self.expect(&TokenKind::Colon)?;
            let else_expr = self.parse_expr()?;
            return Ok(Expr::Ternary {
                cond: Box::new(cond),
                then_expr: Box::new(then_expr),
                else_expr: Box::new(else_expr),
            });
        }
        Ok(cond)
    }

    fn parse_null_coalesce(&mut self) -> Result<Expr, ParseError> {
        let mut left = self.parse_or()?;
        while self.match_kind(&TokenKind::NullCoalesce) {
            let right = self.parse_or()?;
            left = Expr::NullCoalesce { left: Box::new(left), right: Box::new(right) };
        }
        Ok(left)
    }

    fn parse_or(&mut self) -> Result<Expr, ParseError> {
        let mut left = self.parse_and()?;
        while self.match_kind(&TokenKind::Or) {
            let right = self.parse_and()?;
            left = Expr::Binary { op: "||".into(), left: Box::new(left), right: Box::new(right) };
        }
        Ok(left)
    }

    fn parse_and(&mut self) -> Result<Expr, ParseError> {
        let mut left = self.parse_bit_or()?;
        while self.match_kind(&TokenKind::And) {
            let right = self.parse_bit_or()?;
            left = Expr::Binary { op: "&&".into(), left: Box::new(left), right: Box::new(right) };
        }
        Ok(left)
    }

    fn parse_bit_or(&mut self) -> Result<Expr, ParseError> {
        let mut left = self.parse_bit_xor()?;
        while self.match_kind(&TokenKind::BitOr) {
            let right = self.parse_bit_xor()?;
            left = Expr::Binary { op: "|".into(), left: Box::new(left), right: Box::new(right) };
        }
        Ok(left)
    }

    fn parse_bit_xor(&mut self) -> Result<Expr, ParseError> {
        let mut left = self.parse_bit_and()?;
        while self.match_kind(&TokenKind::BitXor) {
            let right = self.parse_bit_and()?;
            left = Expr::Binary { op: "^".into(), left: Box::new(left), right: Box::new(right) };
        }
        Ok(left)
    }

    fn parse_bit_and(&mut self) -> Result<Expr, ParseError> {
        let mut left = self.parse_equality()?;
        while self.match_kind(&TokenKind::BitAnd) {
            let right = self.parse_equality()?;
            left = Expr::Binary { op: "&".into(), left: Box::new(left), right: Box::new(right) };
        }
        Ok(left)
    }

    fn parse_equality(&mut self) -> Result<Expr, ParseError> {
        let mut left = self.parse_comparison()?;
        loop {
            let op = match self.peek().kind {
                TokenKind::Eq => "==",
                TokenKind::StrictEq => "===",
                TokenKind::Neq => "!=",
                TokenKind::StrictNeq => "!==",
                _ => break,
            };
            self.advance();
            let right = self.parse_comparison()?;
            left = Expr::Binary { op: op.into(), left: Box::new(left), right: Box::new(right) };
        }
        Ok(left)
    }

    fn parse_comparison(&mut self) -> Result<Expr, ParseError> {
        let mut left = self.parse_shift()?;
        loop {
            let op = match self.peek().kind {
                TokenKind::Lt => "<",
                TokenKind::Le => "<=",
                TokenKind::Gt => ">",
                TokenKind::Ge => ">=",
                _ => break,
            };
            self.advance();
            let right = self.parse_shift()?;
            left = Expr::Binary { op: op.into(), left: Box::new(left), right: Box::new(right) };
        }
        Ok(left)
    }

    fn parse_shift(&mut self) -> Result<Expr, ParseError> {
        let mut left = self.parse_additive()?;
        loop {
            let op = match self.peek().kind {
                TokenKind::Shl => "<<",
                TokenKind::Shr => ">>",
                _ => break,
            };
            self.advance();
            let right = self.parse_additive()?;
            left = Expr::Binary { op: op.into(), left: Box::new(left), right: Box::new(right) };
        }
        Ok(left)
    }

    fn parse_additive(&mut self) -> Result<Expr, ParseError> {
        let mut left = self.parse_multiplicative()?;
        loop {
            let op = match self.peek().kind {
                TokenKind::Plus => "+",
                TokenKind::Minus => "-",
                TokenKind::Dot => ".",
                _ => break,
            };
            self.advance();
            let right = self.parse_multiplicative()?;
            left = Expr::Binary { op: op.into(), left: Box::new(left), right: Box::new(right) };
        }
        Ok(left)
    }

    fn parse_multiplicative(&mut self) -> Result<Expr, ParseError> {
        let mut left = self.parse_unary()?;
        loop {
            let op = match self.peek().kind {
                TokenKind::Star => "*",
                TokenKind::Slash => "/",
                TokenKind::Percent => "%",
                _ => break,
            };
            self.advance();
            let right = self.parse_unary()?;
            left = Expr::Binary { op: op.into(), left: Box::new(left), right: Box::new(right) };
        }
        Ok(left)
    }

    fn parse_unary(&mut self) -> Result<Expr, ParseError> {
        match self.peek().kind {
            TokenKind::Minus => {
                self.advance();
                Ok(Expr::Unary { op: "-".into(), operand: Box::new(self.parse_unary()?) })
            }
            TokenKind::Bang => {
                self.advance();
                Ok(Expr::Unary { op: "!".into(), operand: Box::new(self.parse_unary()?) })
            }
            TokenKind::BitNot => {
                self.advance();
                Ok(Expr::Unary { op: "~".into(), operand: Box::new(self.parse_unary()?) })
            }
            _ => self.parse_postfix(),
        }
    }

    fn parse_postfix(&mut self) -> Result<Expr, ParseError> {
        let mut expr = self.parse_primary()?;
        loop {
            if self.match_kind(&TokenKind::Arrow) {
                let member = self.expect_ident()?;
                if self.match_kind(&TokenKind::LParen) {
                    let args = self.parse_arg_list()?;
                    expr = Expr::MethodCall { target: Box::new(expr), method: member, args };
                } else {
                    expr = Expr::PropAccess { target: Box::new(expr), prop: member };
                }
            } else if self.peek().kind == TokenKind::LBracket && self.peek_at(1).kind != TokenKind::RBracket {
                self.advance();
                let idx = self.parse_expr()?;
                self.expect(&TokenKind::RBracket)?;
                expr = Expr::Index { target: Box::new(expr), index: Box::new(idx) };
            } else if self.peek().kind == TokenKind::LParen {
                self.advance();
                let args = self.parse_arg_list()?;
                expr = Expr::ClosureCall { callee: Box::new(expr), args };
            } else {
                break;
            }
        }
        Ok(expr)
    }

    fn parse_arg_list(&mut self) -> Result<Vec<Expr>, ParseError> {
        let mut args = Vec::new();
        if self.peek().kind != TokenKind::RParen {
            loop {
                args.push(self.parse_expr()?);
                if !self.match_kind(&TokenKind::Comma) {
                    break;
                }
            }
        }
        self.expect(&TokenKind::RParen)?;
        Ok(args)
    }

    fn parse_primary(&mut self) -> Result<Expr, ParseError> {
        let tok = self.peek().clone();
        match tok.kind {
            TokenKind::IntLit(v) => {
                self.advance();
                Ok(Expr::IntLit(v))
            }
            TokenKind::FloatLit(v) => {
                self.advance();
                Ok(Expr::FloatLit(v))
            }
            TokenKind::StringLit(s) => {
                self.advance();
                // Support safe {$var} interpolation inside strings
                if s.contains("{$") {
                    let mut parts: Vec<Expr> = Vec::new();
                    let mut rest = s.as_str();
                    while let Some(pos) = rest.find("{$") {
                        if pos > 0 {
                            parts.push(Expr::StringLit(rest[..pos].to_string()));
                        }
                        let after = &rest[pos + 2..];
                        if let Some(end) = after.find('}') {
                            let vname = &after[..end];
                            if !vname.is_empty() && vname.chars().all(|c| c.is_alphanumeric() || c == '_') {
                                parts.push(Expr::Var(vname.to_string()));
                                rest = &after[end + 1..];
                                continue;
                            }
                        }
                        parts.push(Expr::StringLit("{$".to_string()));
                        rest = after;
                    }
                    if !rest.is_empty() {
                        parts.push(Expr::StringLit(rest.to_string()));
                    }
                    let mut acc = parts.remove(0);
                    for p in parts {
                        acc = Expr::Binary { op: ".".into(), left: Box::new(acc), right: Box::new(p) };
                    }
                    Ok(acc)
                } else {
                    Ok(Expr::StringLit(s))
                }
            }
            TokenKind::True => {
                self.advance();
                Ok(Expr::BoolLit(true))
            }
            TokenKind::False => {
                self.advance();
                Ok(Expr::BoolLit(false))
            }
            TokenKind::Null => {
                self.advance();
                Ok(Expr::NullLit)
            }
            TokenKind::Var(name) => {
                self.advance();
                Ok(Expr::Var(name))
            }
            TokenKind::New => {
                self.advance();
                let class_name = self.expect_ident()?;
                let args = if self.match_kind(&TokenKind::LParen) {
                    self.parse_arg_list()?
                } else {
                    Vec::new()
                };
                Ok(Expr::NewObj { class_name, args })
            }
            TokenKind::Ident(name) => {
                self.advance();
                if self.match_kind(&TokenKind::DoubleColon) {
                    let member = self.expect_ident()?;
                    if self.match_kind(&TokenKind::LParen) {
                        let args = self.parse_arg_list()?;
                        Ok(Expr::StaticCall { class_name: name, method: member, args })
                    } else {
                        Ok(Expr::StaticConst { class_name: name, name: member })
                    }
                } else {
                    self.expect(&TokenKind::LParen)?;
                    let args = self.parse_arg_list()?;
                    Ok(Expr::Call { name, args })
                }
            }
            TokenKind::Fn => {
                self.advance();
                self.expect(&TokenKind::LParen)?;
                let params = self.parse_param_list()?;
                self.expect(&TokenKind::RParen)?;
                if self.match_kind(&TokenKind::Colon) {
                    let _ = self.parse_type()?;
                }
                self.expect(&TokenKind::FatArrow)?;
                let body = self.parse_expr()?;
                Ok(Expr::ArrowFn { params, body: Box::new(body) })
            }
            TokenKind::Match => {
                self.advance();
                self.expect(&TokenKind::LParen)?;
                let subject = self.parse_expr()?;
                self.expect(&TokenKind::RParen)?;
                self.expect(&TokenKind::LBrace)?;
                let mut arms = Vec::new();
                let mut default_arm = None;
                while !matches!(self.peek().kind, TokenKind::RBrace | TokenKind::Eof) {
                    if self.match_kind(&TokenKind::Default) {
                        self.expect(&TokenKind::FatArrow)?;
                        let res = self.parse_expr()?;
                        default_arm = Some(Box::new(res));
                    } else {
                        let mut conds = Vec::new();
                        loop {
                            conds.push(self.parse_expr()?);
                            if !self.match_kind(&TokenKind::Comma) {
                                break;
                            }
                            if self.peek().kind == TokenKind::FatArrow {
                                break;
                            }
                        }
                        self.expect(&TokenKind::FatArrow)?;
                        let res = self.parse_expr()?;
                        arms.push((conds, res));
                    }
                    let _ = self.match_kind(&TokenKind::Comma);
                }
                self.expect(&TokenKind::RBrace)?;
                Ok(Expr::MatchExpr {
                    subject: Box::new(subject),
                    arms,
                    default_arm,
                })
            }
            TokenKind::LParen => {
                self.advance();
                let e = self.parse_expr()?;
                self.expect(&TokenKind::RParen)?;
                Ok(e)
            }
            TokenKind::LBracket => {
                self.advance();
                let mut entries = Vec::new();
                while self.peek().kind != TokenKind::RBracket && self.peek().kind != TokenKind::Eof {
                    let first = self.parse_expr()?;
                    if self.match_kind(&TokenKind::FatArrow) {
                        let val = self.parse_expr()?;
                        entries.push((Some(first), val));
                    } else {
                        entries.push((None, first));
                    }
                    if !self.match_kind(&TokenKind::Comma) {
                        break;
                    }
                }
                self.expect(&TokenKind::RBracket)?;
                Ok(Expr::ArrayLit { entries })
            }
            _ => Err(self.err(format!("Unexpected token {:?}", tok.kind))),
        }
    }
}
