import { signupSchema, loginSchema, otpLoginSchema, resetPasswordSchema, createTeamMemberSchema, updateTeamMemberSchema } from "../validators/auth.validator.js";
import * as authService from "../services/auth.service.js";

export async function signup(req, res, next) {
  try {
    const data = signupSchema.parse(req.body);
    const result = await authService.signup(data);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

export async function listTeamMembers(req, res, next) {
  try {
    const result = await authService.listTeamMembers(req.auth.companyId);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function createTeamMember(req, res, next) {
  try {
    const data = createTeamMemberSchema.parse(req.body);
    const result = await authService.createTeamMember(req.auth.companyId, data);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

export async function updateTeamMember(req, res, next) {
  try {
    const data = updateTeamMemberSchema.parse(req.body);
    const result = await authService.updateTeamMember(req.auth.companyId, req.params.id, data);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function removeTeamMember(req, res, next) {
  try {
    const result = await authService.removeTeamMember(req.auth.companyId, req.params.id, req.auth.sub);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function login(req, res, next) {
  try {
    const data = loginSchema.parse(req.body);
    const result = await authService.login(data);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function otpLogin(req, res, next) {
  try {
    const result = await authService.otpLogin(otpLoginSchema.parse(req.body));
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function resetPassword(req, res, next) {
  try {
    res.json(await authService.resetPassword(resetPasswordSchema.parse(req.body)));
  } catch (err) {
    next(err);
  }
}
