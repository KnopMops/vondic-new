use std::collections::{HashMap, HashSet};

use crate::ast::*;

/// KPHP-style pre-C++ static semantic & type checker pass.
/// Catches structural/type/arity/OOP errors cleanly BEFORE C++ codegen and g++.
pub fn check_program(program: &Program) -> Result<(), String> {
    let mut errors: Vec<String> = Vec::new();

    let mut iface_map: HashMap<&str, &InterfaceDecl> = HashMap::new();
    for iface in &program.interfaces {
        if iface_map.insert(iface.name.as_str(), iface).is_some() {
            errors.push(format!("Duplicate interface declaration '{}'", iface.name));
        }
    }

    let mut trait_map: HashMap<&str, &TraitDecl> = HashMap::new();
    for tr in &program.traits {
        if trait_map.insert(tr.name.as_str(), tr).is_some() {
            errors.push(format!("Duplicate trait declaration '{}'", tr.name));
        }
    }

    let mut class_map: HashMap<&str, &ClassDecl> = HashMap::new();
    for cls in &program.classes {
        if class_map.insert(cls.name.as_str(), cls).is_some() {
            errors.push(format!("Duplicate class declaration '{}'", cls.name));
        }
    }

    let mut enum_names: HashSet<&str> = HashSet::new();
    for en in &program.enums {
        if !enum_names.insert(en.name.as_str()) {
            errors.push(format!("Duplicate enum declaration '{}'", en.name));
        }
    }

    // Function signature table: name -> (min_args, max_args)
    let mut fn_arities: HashMap<&str, (usize, usize)> = HashMap::new();
    for f in &program.functions {
        if fn_arities.contains_key(f.name.as_str()) {
            errors.push(format!("Duplicate function declaration '{}'", f.name));
            continue;
        }
        let max_args = f.params.len();
        let min_args = f.params.iter().filter(|p| p.default.is_none()).count();
        fn_arities.insert(f.name.as_str(), (min_args, max_args));
    }

    // Validate OOP hierarchy, traits, and interface contracts
    for cls in &program.classes {
        if let Some(ref parent) = cls.parent {
            if !class_map.contains_key(parent.as_str()) {
                errors.push(format!("Class '{}' extends unknown parent class '{}'", cls.name, parent));
            }
            if parent == &cls.name {
                errors.push(format!("Class '{}' cannot extend itself", cls.name));
            }
        }
        for tname in &cls.traits {
            if !trait_map.contains_key(tname.as_str()) {
                errors.push(format!("Class '{}' uses unknown trait '{}'", cls.name, tname));
            }
        }
        let mut all_methods: HashSet<&str> = cls.methods.iter().map(|m| m.name.as_str()).collect();
        for tname in &cls.traits {
            if let Some(tr) = trait_map.get(tname.as_str()) {
                for m in &tr.methods {
                    all_methods.insert(m.name.as_str());
                }
            }
        }
        let mut cur_parent = cls.parent.as_deref();
        let mut guard = 0;
        while let Some(p) = cur_parent {
            guard += 1;
            if guard > 32 {
                errors.push(format!("Cyclic inheritance detected in class '{}'", cls.name));
                break;
            }
            if let Some(pc) = class_map.get(p) {
                for m in &pc.methods {
                    all_methods.insert(m.name.as_str());
                }
                cur_parent = pc.parent.as_deref();
            } else {
                break;
            }
        }
        for iname in &cls.implements {
            match iface_map.get(iname.as_str()) {
                None => errors.push(format!("Class '{}' implements unknown interface '{}'", cls.name, iname)),
                Some(iface) => {
                    for req_m in &iface.methods {
                        if !all_methods.contains(req_m.name.as_str()) {
                            errors.push(format!(
                                "Class '{}' does not implement required method '{}::{}()'",
                                cls.name, iname, req_m.name
                            ));
                        }
                    }
                }
            }
        }

        for m in &cls.methods {
            check_stmts(&m.body, 0, &class_map, &enum_names, &fn_arities, &mut errors);
        }
    }

    for f in &program.functions {
        check_stmts(&f.body, 0, &class_map, &enum_names, &fn_arities, &mut errors);
    }
    check_stmts(&program.statements, 0, &class_map, &enum_names, &fn_arities, &mut errors);

    if errors.is_empty() {
        Ok(())
    } else {
        Err(format!("Type/Semantic check failed ({} error(s)):\n  - {}", errors.len(), errors.join("\n  - ")))
    }
}

fn check_stmts(
    stmts: &[Stmt],
    loop_depth: usize,
    classes: &HashMap<&str, &ClassDecl>,
    enums: &HashSet<&str>,
    fn_arities: &HashMap<&str, (usize, usize)>,
    errors: &mut Vec<String>,
) {
    for stmt in stmts {
        match stmt {
            Stmt::Break if loop_depth == 0 => errors.push("'break' used outside of loop/switch".into()),
            Stmt::Continue if loop_depth == 0 => errors.push("'continue' used outside of loop".into()),
            Stmt::VarAssign { value, .. } => check_expr(value, classes, enums, fn_arities, errors),
            Stmt::PropAssign { target, value, .. } => {
                check_expr(target, classes, enums, fn_arities, errors);
                check_expr(value, classes, enums, fn_arities, errors);
            }
            Stmt::IndexAssign { target, index, value } => {
                check_expr(target, classes, enums, fn_arities, errors);
                if let Some(i) = index {
                    check_expr(i, classes, enums, fn_arities, errors);
                }
                check_expr(value, classes, enums, fn_arities, errors);
            }
            Stmt::Echo(vals) => {
                for v in vals {
                    check_expr(v, classes, enums, fn_arities, errors);
                }
            }
            Stmt::Return(Some(e)) | Stmt::Throw(e) | Stmt::ExprStmt(e) => {
                check_expr(e, classes, enums, fn_arities, errors);
            }
            Stmt::If { branches, else_body } => {
                for (cond, body) in branches {
                    check_expr(cond, classes, enums, fn_arities, errors);
                    check_stmts(body, loop_depth, classes, enums, fn_arities, errors);
                }
                check_stmts(else_body, loop_depth, classes, enums, fn_arities, errors);
            }
            Stmt::Switch { expr, cases } => {
                check_expr(expr, classes, enums, fn_arities, errors);
                for (pat, body) in cases {
                    if let Some(p) = pat {
                        check_expr(p, classes, enums, fn_arities, errors);
                    }
                    check_stmts(body, loop_depth + 1, classes, enums, fn_arities, errors);
                }
            }
            Stmt::TryCatch { try_body, catch_body, finally_body, .. } => {
                check_stmts(try_body, loop_depth, classes, enums, fn_arities, errors);
                check_stmts(catch_body, loop_depth, classes, enums, fn_arities, errors);
                check_stmts(finally_body, loop_depth, classes, enums, fn_arities, errors);
            }
            Stmt::While { cond, body } => {
                check_expr(cond, classes, enums, fn_arities, errors);
                check_stmts(body, loop_depth + 1, classes, enums, fn_arities, errors);
            }
            Stmt::For { init, cond, step, body } => {
                if let Some(i) = init {
                    check_stmts(&[i.as_ref().clone()], loop_depth + 1, classes, enums, fn_arities, errors);
                }
                if let Some(c) = cond {
                    check_expr(c, classes, enums, fn_arities, errors);
                }
                if let Some(s) = step {
                    check_stmts(&[s.as_ref().clone()], loop_depth + 1, classes, enums, fn_arities, errors);
                }
                check_stmts(body, loop_depth + 1, classes, enums, fn_arities, errors);
            }
            Stmt::Foreach { iterable, body, .. } => {
                check_expr(iterable, classes, enums, fn_arities, errors);
                check_stmts(body, loop_depth + 1, classes, enums, fn_arities, errors);
            }
            _ => {}
        }
    }
}

fn check_expr(
    expr: &Expr,
    classes: &HashMap<&str, &ClassDecl>,
    enums: &HashSet<&str>,
    fn_arities: &HashMap<&str, (usize, usize)>,
    errors: &mut Vec<String>,
) {
    match expr {
        Expr::Unary { operand, .. } => check_expr(operand, classes, enums, fn_arities, errors),
        Expr::Binary { left, right, .. } | Expr::NullCoalesce { left, right } => {
            check_expr(left, classes, enums, fn_arities, errors);
            check_expr(right, classes, enums, fn_arities, errors);
        }
        Expr::Ternary { cond, then_expr, else_expr } => {
            check_expr(cond, classes, enums, fn_arities, errors);
            check_expr(then_expr, classes, enums, fn_arities, errors);
            check_expr(else_expr, classes, enums, fn_arities, errors);
        }
        Expr::NewObj { class_name, args } => {
            if class_name != "Exception" && !classes.contains_key(class_name.as_str()) {
                errors.push(format!("Instantiation of unknown class '{}'", class_name));
            }
            for a in args {
                check_expr(a, classes, enums, fn_arities, errors);
            }
        }
        Expr::Call { name, args } => {
            if let Some(&(min_a, max_a)) = fn_arities.get(name.as_str()) {
                if args.len() < min_a || args.len() > max_a {
                    errors.push(format!(
                        "Function '{}' expects {}..{} argument(s), got {}",
                        name, min_a, max_a, args.len()
                    ));
                }
            }
            for a in args {
                check_expr(a, classes, enums, fn_arities, errors);
            }
        }
        Expr::StaticCall { class_name, args, .. } => {
            if !classes.contains_key(class_name.as_str()) && !enums.contains(class_name.as_str()) {
                errors.push(format!("Static call on unknown class/enum '{}'", class_name));
            }
            for a in args {
                check_expr(a, classes, enums, fn_arities, errors);
            }
        }
        Expr::MethodCall { target, args, .. } | Expr::NullSafeCall { target, args, .. } => {
            check_expr(target, classes, enums, fn_arities, errors);
            for a in args {
                check_expr(a, classes, enums, fn_arities, errors);
            }
        }
        Expr::PropAccess { target, .. } | Expr::NullSafeProp { target, .. } => {
            check_expr(target, classes, enums, fn_arities, errors);
        }
        Expr::ArrayLit { entries } => {
            for (k, v) in entries {
                if let Some(ke) = k {
                    check_expr(ke, classes, enums, fn_arities, errors);
                }
                check_expr(v, classes, enums, fn_arities, errors);
            }
        }
        Expr::Index { target, index } => {
            check_expr(target, classes, enums, fn_arities, errors);
            check_expr(index, classes, enums, fn_arities, errors);
        }
        Expr::ArrowFn { body, .. } => check_expr(body, classes, enums, fn_arities, errors),
        Expr::Closure { body, .. } => check_stmts(body, 0, classes, enums, fn_arities, errors),
        Expr::MatchExpr { subject, arms, default_arm } => {
            check_expr(subject, classes, enums, fn_arities, errors);
            for (conds, res) in arms {
                for c in conds {
                    check_expr(c, classes, enums, fn_arities, errors);
                }
                check_expr(res, classes, enums, fn_arities, errors);
            }
            if let Some(d) = default_arm {
                check_expr(d, classes, enums, fn_arities, errors);
            }
        }
        Expr::ClosureCall { callee, args } => {
            check_expr(callee, classes, enums, fn_arities, errors);
            for a in args {
                check_expr(a, classes, enums, fn_arities, errors);
            }
        }
        _ => {}
    }
}
